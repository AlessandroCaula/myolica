import { type DataOf, defineServer, loadEach, parseNamedList, type ServerContext } from "@myolica/sdk/server";
import { loadFromDeezer } from "./deezer";
import { type Chart, loadFromSpotify } from "./spotify";
import type { MusicChartsSettings } from "./widget";

/** Rows for a tall or wide panel (10–14 rows) with room to spare; each one costs a cover lookup. */
const TRACKS = 20;

/**
 * Spotify's charts (through kworb.net, an unofficial source) first; Deezer's when they fail. When both fail,
 * Spotify's error is the one shown (e.g. "No Spotify chart for …").
 */
async function load(country: string, signal: AbortSignal): Promise<Chart> {
  try {
    return await loadFromSpotify(country, TRACKS, signal);
  } catch (err) {
    return await loadFromDeezer(country, TRACKS, signal).catch(() => Promise.reject(err));
  }
}

const server = defineServer({
  // kworb publishes yesterday's chart once a day.
  interval: "24h",
  minInterval: "30m",
  // The first update looks up every track's cover.
  timeout: "1m",

  async fetch({ settings, signal }: ServerContext<MusicChartsSettings>) {
    const charts = parseNamedList(settings.charts);
    if (charts.length === 0) throw new Error("No charts set");
    const { loaded, failed } = await loadEach(
      charts,
      (chart) => load(chart.value, signal),
      (chart) => chart.name ?? chart.value,
    );
    return { charts: loaded.map(({ item, result }) => ({ name: item.name ?? item.value, ...result })), failed };
  },
});

export default server;
export type MusicChartsData = DataOf<typeof server>;
