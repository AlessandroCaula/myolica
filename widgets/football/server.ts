import { defineServer, type DataOf, type ServerContext } from "@myolica/sdk/server";
import { loadFromEspn } from "./espn";
import { loadFromFootballData } from "./football-data";
import type { Game, TeamData } from "./games";
import type { FootballSettings } from "./widget";

const RESULTS = 5;
/** As many as the widget shows at most. */
const FIXTURES = 3;

/** The official API first; ESPN when it fails (no key, a rejected key, or the service is down). */
async function load(team: string, signal: AbortSignal): Promise<TeamData & { source: string }> {
  try {
    return { ...(await loadFromFootballData(team, signal)), source: "football-data.org" };
  } catch (err) {
    if (signal.aborted) throw err;
    return { ...(await loadFromEspn(team, signal)), source: "ESPN" };
  }
}

const byTime = (a: Game, b: Game) => a.time - b.time;
const only = (state: Game["state"], games: Game[]) => games.filter((g) => g.state === state).sort(byTime);

const server = defineServer({
  // Results and fixtures change a few times a week: once a day is plenty (Update every can change it).
  interval: "24h",
  // The free football-data.org plan allows 10 requests a minute; ESPN takes ~16 per update.
  minInterval: "5m",

  async fetch({ settings, signal }: ServerContext<FootballSettings>) {
    const { games, table, source } = await load(settings.team, signal);
    return {
      source,
      live: only("live", games)[0],
      /** Oldest first. */
      results: only("finished", games).slice(-RESULTS),
      fixtures: only("upcoming", games).slice(0, FIXTURES),
      /** The whole table (~20 short rows): the widget shows as many around the team as fit. */
      table,
    };
  },
});

export default server;
export type FootballData = DataOf<typeof server>;
