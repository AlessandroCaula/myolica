// Deezer's public API, no key. Deezer publishes its charts as playlists ("Top Worldwide", "Top Italy", …)
// from the "Deezer Charts" account; Apple's chart feeds have no worldwide chart.

import {
  defineServer,
  fetchJson,
  loadEach,
  parseNamedList,
  proxyImage,
  rememberSearches,
  type DataOf,
  type ServerContext,
} from "@myolica/sdk/server";
import type { MusicChartsSettings } from "./widget";

const API = "https://api.deezer.com";
/** Enough rows for the largest panel. */
const TRACKS = 30;
/** Covers are shown at up to ~60 px: twice that for sharp screens. */
const COVER_PX = 120;

interface Track {
  id: number;
  title_short: string;
  link: string;
  md5_image: string;
  artist: { name: string };
}

/** The chart playlist for a country name ("Worldwide", "Italy"), or a playlist id as is. */
const findChart = rememberSearches(async (query, signal) => {
  if (/^\d+$/.test(query)) return query;
  const { data } = await fetchJson<{ data: { id: number; title: string; user: { name: string } }[] }>(
    `${API}/search/playlist?q=${encodeURIComponent(`top ${query}`)}&limit=25`,
    signal,
  );
  const chart = data.find((p) => p.user.name === "Deezer Charts" && p.title.toLowerCase() === `top ${query}`);
  if (!chart) throw new Error(`No Deezer chart for "${query}"`);
  return String(chart.id);
});

async function loadChart(query: string, signal: AbortSignal) {
  const id = await findChart(query, signal);
  // Deezer reports errors (e.g. an unknown playlist) with status 200 and an `error` object.
  const res = await fetchJson<{ data?: Track[]; error?: { message?: string } }>(
    `${API}/playlist/${id}/tracks?limit=${TRACKS}`,
    signal,
  );
  if (!res.data) throw new Error(res.error?.message ?? "Deezer sent no tracks");
  return res.data.map((t) => ({
    id: t.id,
    title: t.title_short,
    artist: t.artist.name,
    link: t.link,
    cover: proxyImage(`https://cdn-images.dzcdn.net/images/cover/${t.md5_image}/${COVER_PX}x${COVER_PX}-000000-80-0-0.jpg`),
  }));
}

const server = defineServer({
  // Charts are updated once a day.
  interval: "6h",
  minInterval: "30m",

  async fetch({ settings, signal }: ServerContext<MusicChartsSettings>) {
    const charts = parseNamedList(settings.charts);
    if (charts.length === 0) throw new Error("No charts set");
    const { loaded, failed } = await loadEach(
      charts,
      (chart) => loadChart(chart.value, signal),
      (chart) => chart.name ?? chart.value,
    );
    return { charts: loaded.map(({ item, result }) => ({ name: item.name ?? item.value, tracks: result })), failed };
  },
});

export default server;
export type MusicChartsData = DataOf<typeof server>;
