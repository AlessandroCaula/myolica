import { defineServer, HttpError, type DataOf, type ServerContext } from "@myolica/sdk/server";
import { loadFromEspn } from "./espn";
import { loadFromFootballData } from "./football-data";
import type { Game, TeamData } from "./games";
import type { FootballSettings } from "./widget";

const RESULTS = 5;
/** More than a 2×2 shows: a taller panel lists as many of them as fit. */
const FIXTURES = 10;

const KEY = "FOOTBALL_DATA_KEY";

/**
 * The official API when there's a key; ESPN without one, or when it fails (the key is refused, the service is down).
 * Settings learns whether the key worked.
 */
async function load({ settings, signal, secret, reportKey }: ServerContext<FootballSettings>): Promise<TeamData> {
  const key = secret(KEY);
  if (!key) return loadFromEspn(settings.team, signal);
  try {
    const data = await loadFromFootballData(settings.team, signal, key);
    reportKey(KEY, true);
    return data;
  } catch (err) {
    if (signal.aborted) throw err;
    // football-data.org answers 400 "Your API token is invalid" for a wrong key (our requests are otherwise fixed and
    // valid), 401/403 for one it won't accept.
    if (err instanceof HttpError && [400, 401, 403].includes(err.status)) reportKey(KEY, false);
    return await loadFromEspn(settings.team, signal);
  }
}

const byTime = (a: Game, b: Game) => a.time - b.time;
const only = (state: Game["state"], games: Game[]) => games.filter((g) => g.state === state).sort(byTime);

const server = defineServer({
  // Results and fixtures change a few times a week: once a day is plenty (Update every can change it).
  interval: "24h",
  // The free football-data.org plan allows 10 requests a minute; ESPN takes ~16 per update.
  minInterval: "5m",

  async fetch(ctx: ServerContext<FootballSettings>) {
    if (!ctx.settings.team.trim()) throw new Error("Pick your team in the widget's settings");
    const { games, table } = await load(ctx);
    return {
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
