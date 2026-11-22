// ESPN's public site API: the fallback when football-data.org fails. No key, but unofficial (it may change).
// A team's "all competitions" schedule has its results (newest first) and, with ?fixture=true, its fixtures.

import { BROWSER_HEADERS, fetchJson, rememberSearches } from "@myolica/sdk/server";
import { findByName, type Game, shortCompetition, type TeamData, teamGoals } from "./games";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const STANDINGS = "https://site.api.espn.com/apis/v2/sports/soccer";
/** Leagues searched for the team's name, in this order. */
const LEAGUES = ["ita.1", "eng.1", "esp.1", "ger.1", "fra.1", "ned.1", "por.1", "bra.1", "usa.1"];

interface Team {
  id: string;
  displayName: string;
  shortDisplayName: string;
  abbreviation: string;
}

interface Schedule {
  events: {
    date: string;
    league?: { abbreviation?: string; name?: string };
    competitions: {
      status: { type: { state: "pre" | "in" | "post"; completed: boolean } };
      competitors: { homeAway: "home" | "away"; team: Team; score?: { value?: number } }[];
    }[];
  }[];
}

interface Standings {
  children: { standings: { entries: { team: Team; stats: { name: string; value: number }[] }[] } }[];
}

// ESPN answers 403 to clients that don't look like a browser.
const get = <T>(url: string, signal: AbortSignal) => fetchJson<T>(url, signal, BROWSER_HEADERS);

/** One request per league until the team is found. */
const findTeam = rememberSearches(async (query, signal) => {
  for (const league of LEAGUES) {
    const { sports } = await get<{ sports: { leagues: { teams: { team: Team }[] }[] }[] }>(
      `${SITE}/${league}/teams`,
      signal,
    );
    const found = findByName(sports[0]?.leagues[0]?.teams ?? [], query, ({ team }) => [
      team.shortDisplayName,
      team.displayName,
      team.abbreviation,
    ]);
    if (found) return { team: found.team, league };
  }
  throw new Error(`No team "${query}" on ESPN`);
});

/** The team's official matches in a schedule (friendlies and postponed matches left out). */
function toGames(schedule: Schedule, teamId: string): Game[] {
  return schedule.events.flatMap((event): Game[] => {
    const competition = event.league?.name ?? event.league?.abbreviation ?? "";
    const match = event.competitions[0];
    const own = match?.competitors.find((c) => c.team.id === teamId);
    const other = match?.competitors.find((c) => c.team.id !== teamId);
    if (!match || !own || !other || /friendly/i.test(competition)) return [];
    const { state, completed } = match.status.type;
    if (state === "post" && !completed) return [];
    const home = own.homeAway === "home";
    const [homeSide, awaySide] = home ? [own, other] : [other, own];
    return [
      {
        time: Date.parse(event.date),
        competition: shortCompetition(competition),
        home,
        opponent: other.team.shortDisplayName,
        goals: state === "pre" ? undefined : teamGoals(home, homeSide.score?.value, awaySide.score?.value),
        state: state === "pre" ? "upcoming" : state === "in" ? "live" : "finished",
      },
    ];
  });
}

export async function loadFromEspn(query: string, signal: AbortSignal): Promise<TeamData> {
  const { team, league } = await findTeam(query, signal);
  const [results, fixtures, standings] = await Promise.all([
    get<Schedule>(`${SITE}/all/teams/${team.id}/schedule`, signal),
    get<Schedule>(`${SITE}/all/teams/${team.id}/schedule?fixture=true`, signal),
    get<Standings>(`${STANDINGS}/${league}/standings`, signal),
  ]);

  const stat = (stats: { name: string; value: number }[], name: string) =>
    stats.find((s) => s.name === name)?.value ?? 0;
  const table = (standings.children[0]?.standings.entries ?? [])
    .map((entry) => ({
      position: stat(entry.stats, "rank"),
      team: entry.team.shortDisplayName,
      played: stat(entry.stats, "gamesPlayed"),
      points: stat(entry.stats, "points"),
      own: entry.team.id === team.id,
    }))
    .sort((a, b) => a.position - b.position);
  return { games: [...toGames(results, team.id), ...toGames(fixtures, team.id)], table };
}
