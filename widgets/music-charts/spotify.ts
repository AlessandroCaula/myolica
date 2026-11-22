// Spotify's daily charts (the global one and 76 countries), as published on kworb.net: Spotify's own chart
// site needs a login. kworb's pages are plain HTML tables; the covers come from Spotify's public oEmbed
// endpoint, one request per track, remembered since a track's cover doesn't change. Spotify answers floods
// of lookups with 429 (too many requests), so they're made a few at a time and paused after a 429.

import { BROWSER_HEADERS, fetchJson, fetchText, HttpError, proxyImage, rememberSearches } from "@myolica/sdk/server";

const SITE = "https://kworb.net/spotify";
/** Names people type for a chart that kworb lists under another name. */
const ALIASES: Record<string, string> = { worldwide: "global", world: "global", uk: "gb", usa: "us" };
/** Cover lookups at once: a first load of 30 covers takes a few seconds, without flooding Spotify. */
const COVER_BATCH = 5;
/** After a 429, no cover lookups for this long; the charts show without the missing covers meanwhile. */
const PAUSE_MS = 30 * 60_000;
/** Covers of every chart's tracks, with room for the charts to change for weeks. */
const MAX_COVERS = 2000;

export interface Chart {
  /** Where the chart came from, shown on the widget. */
  source: string;
  /** The day the chart counts ("2026-10-23"), when the source says. */
  date?: string;
  tracks: { id: string; title: string; artist: string; link: string; streams?: number; cover?: string }[];
  /** The #1's cover, bigger, for the smallest layout. */
  topCover?: string;
}

/** kworb's code for a chart ("global", "it"), from a country's name, a code or an alias. */
const findCountry = rememberSearches(async (query, signal) => {
  const wanted = ALIASES[query] ?? query;
  const index = await fetchText(`${SITE}/`, signal);
  // One row per country: its name, then links to its pages ("country/it_daily.html").
  const rows = index.matchAll(
    /<td class="mp text">([^<]+)<\/td>\s*<td class="mp text"><a href="country\/(\w+)_daily\.html">/g,
  );
  for (const [, name, code] of rows) {
    if (code === wanted || name!.trim().toLowerCase() === wanted) return code!;
  }
  throw new Error(`No Spotify chart for "${query}"`);
});

/** The few entities kworb's text could carry; titles are mostly plain UTF-8. */
const decode = (text: string) =>
  text.replace(
    /&(amp|lt|gt|quot|#39);/g,
    (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[name]!,
  );

/** The inner HTML of each cell of a table row. */
const cellsOf = (row: string) => [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => m[1]!);

/** The chart's rows. Columns are found by their headings, so a reordered table still reads right. */
function parseChart(html: string, count: number) {
  const headings = cellsOf(/<thead>([\s\S]*?)<\/thead>/.exec(html)?.[1] ?? "");
  const titleAt = headings.indexOf("Artist and Title");
  const streamsAt = headings.indexOf("Streams");
  const body = /<tbody>([\s\S]*?)(?:<\/tbody>|$)/.exec(html)?.[1];
  if (titleAt < 0 || streamsAt < 0 || !body) throw new Error("kworb.net's page has changed");

  const tracks = [];
  for (const row of body.split("<tr>").slice(1, count + 1)) {
    const cells = cellsOf(row);
    const cell = cells[titleAt] ?? "";
    // "<a artist>Geolier</a> - <a track>NON SEI PIÙ TU</a> (w/ <a artist>Lazza</a>)"
    const track = /<a href="\.\.\/track\/(\w+)\.html">([^<]*)<\/a>/.exec(cell);
    if (!track) continue;
    const artists = [...cell.matchAll(/<a href="\.\.\/artist\/\w+\.html">([^<]*)<\/a>/g)].map((m) => decode(m[1]!));
    tracks.push({
      id: track[1]!,
      title: decode(track[2]!),
      artist: artists.join(", "),
      link: `https://open.spotify.com/track/${track[1]}`,
      streams: Number(cells[streamsAt]?.replace(/,/g, "")) || undefined,
    });
  }
  if (tracks.length === 0) throw new Error("kworb.net's page has changed");
  // "Spotify Daily Chart - Italy - 2026/10/23"
  const date = /Spotify Daily Chart - .*? - (\d{4})\/(\d\d)\/(\d\d)/.exec(html)?.slice(1).join("-");
  return { tracks, date };
}

/** Track id → its cover's address on Spotify's image server. Failed lookups aren't kept, so they're retried. */
const covers = new Map<string, string>();
/** When cover lookups may start again after a 429. */
let pausedUntil = 0;

async function coverOf(id: string, signal: AbortSignal): Promise<string | undefined> {
  const known = covers.get(id);
  if (known || Date.now() < pausedUntil) return known;
  const url = `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/track/${id}`)}`;
  // Spotify refuses unknown clients sooner.
  const { thumbnail_url } = await fetchJson<{ thumbnail_url?: unknown }>(url, signal, BROWSER_HEADERS).catch((err) => {
    if (err instanceof HttpError && err.status === 429) pausedUntil = Date.now() + PAUSE_MS;
    return { thumbnail_url: undefined };
  });
  if (typeof thumbnail_url !== "string" || !thumbnail_url.startsWith("https://")) return undefined;
  covers.set(id, thumbnail_url);
  if (covers.size > MAX_COVERS) covers.delete(covers.keys().next().value!);
  return thumbnail_url;
}

/** Album art comes in sizes named by a code in its address: 64 px fits a row (2 KB), 300 px the #1 (25 KB). */
const COVER_SIZES = { 64: "4851", 300: "1e02" } as const;
const sized = (cover: string, px: keyof typeof COVER_SIZES) =>
  cover.replace(/\/ab67616d0000(?:4851|1e02|b273)/, `/ab67616d0000${COVER_SIZES[px]}`);

/** The top `count` tracks of a country's chart ("Global", "Italy", "it"), with covers. */
export async function loadFromSpotify(country: string, count: number, signal: AbortSignal): Promise<Chart> {
  const code = await findCountry(country, signal);
  const { tracks, date } = parseChart(await fetchText(`${SITE}/country/${code}_daily.html`, signal), count);

  const found: (string | undefined)[] = [];
  for (let i = 0; i < tracks.length; i += COVER_BATCH) {
    found.push(...(await Promise.all(tracks.slice(i, i + COVER_BATCH).map((t) => coverOf(t.id, signal)))));
  }
  return {
    source: "Spotify",
    date,
    tracks: tracks.map((t, i) => ({ ...t, cover: found[i] && proxyImage(sized(found[i], 64)) })),
    topCover: found[0] && proxyImage(sized(found[0], 300)),
  };
}
