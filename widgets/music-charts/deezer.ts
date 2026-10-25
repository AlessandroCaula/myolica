// Deezer's public API, no key: the fallback when kworb.net fails. Deezer publishes its charts as playlists
// ("Top Worldwide", "Top Italy", …) from the "Deezer Charts" account, but its country charts are mostly the
// worldwide one: Spotify's are the real local charts.

import { fetchJson, proxyImage, rememberSearches } from "@myolica/sdk/server";
import type { Chart } from "./spotify";

const API = "https://api.deezer.com";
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

/** The top `count` tracks of a country's chart; Deezer calls the global one "Worldwide". */
export async function loadFromDeezer(country: string, count: number, signal: AbortSignal): Promise<Chart> {
  const query = /^(global|world)$/i.test(country.trim()) ? "worldwide" : country;
  const id = await findChart(query, signal);
  // Deezer reports errors (e.g. an unknown playlist) with status 200 and an `error` object.
  const res = await fetchJson<{ data?: Track[]; error?: { message?: string } }>(
    `${API}/playlist/${id}/tracks?limit=${count}`,
    signal,
  );
  if (!res.data) throw new Error(res.error?.message ?? "Deezer sent no tracks");
  const coverOf = (t: Track) =>
    proxyImage(`https://cdn-images.dzcdn.net/images/cover/${t.md5_image}/${COVER_PX}x${COVER_PX}-000000-80-0-0.jpg`);
  return {
    source: "Deezer",
    tracks: res.data.map((t) => ({
      id: String(t.id),
      title: t.title_short,
      artist: t.artist.name,
      link: t.link,
      cover: coverOf(t),
    })),
    topCover: res.data[0] && coverOf(res.data[0]),
  };
}
