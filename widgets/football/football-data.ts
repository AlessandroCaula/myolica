// football-data.org: the official source (free plan: top European leagues + Champions League).
// Needs a key (FOOTBALL_DATA_KEY: Settings → API keys, or .env): https://www.football-data.org/client/register

import { fetchJson, rememberSearches } from "@myolica/sdk/server";
import { findByName, type Game, shortCompetition, type TeamData, teamGoals } from "./games";

const API = "https://api.football-data.org/v4";
/** Leagues searched for the team's name, in this order (all in the free plan). */
const LEAGUES = ["SA", "PL", "PD", "BL1", "FL1", "DED", "PPL", "ELC", "BSA"];
const DAY_MS = 86_400_000;

interface Team {
  id: number;
  name: string;
  shortName: string;
  tla: string;
}

interface Match {
  utcDate: string;
  status: "SCHEDULED" | "TIMED" | "IN_PLAY" | "PAUSED" | "FINISHED" | "POSTPONED" | "SUSPENDED" | "CANCELLED";
  competition: { name: string };
  homeTeam: Team;
  awayTeam: Team;
  score: { fullTime: { home: number | null; away: number | null } };
}

interface Table {
  type: string;
  table: { position: number; team: Team; playedGames: number; points: number }[];
}

function get<T>(path: string, signal: AbortSignal, key: string): Promise<T> {
  return fetchJson<T>(`${API}${path}`, signal, { "X-Auth-Token": key });
}

/** One request per league until the team is found. */
const findTeam = rememberSearches(async (query: string, signal: AbortSignal, key: string) => {
  for (const league of LEAGUES) {
    const { teams } = await get<{ teams: Team[] }>(`/competitions/${league}/teams`, signal, key);
    const team = findByName(teams, query, (t) => [t.shortName, t.name, t.tla]);
    if (team) return { team, league };
  }
  throw new Error(`No team "${query}" on football-data.org`);
});

const STATE: Partial<Record<Match["status"], Game["state"]>> = {
  SCHEDULED: "upcoming",
  TIMED: "upcoming",
  IN_PLAY: "live",
  PAUSED: "live",
  FINISHED: "finished",
};

export async function loadFromFootballData(query: string, signal: AbortSignal, key: string): Promise<TeamData> {
  const { team, league } = await findTeam(query, signal, key);
  const day = (offset: number) => new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);
  const [{ matches }, { standings }] = await Promise.all([
    get<{ matches: Match[] }>(`/teams/${team.id}/matches?dateFrom=${day(-60)}&dateTo=${day(60)}`, signal, key),
    get<{ standings: Table[] }>(`/competitions/${league}/standings`, signal, key),
  ]);

  const games = matches.flatMap((m): Game[] => {
    const state = STATE[m.status];
    if (!state) return []; // postponed, cancelled…
    const home = m.homeTeam.id === team.id;
    return [
      {
        time: Date.parse(m.utcDate),
        competition: shortCompetition(m.competition.name),
        home,
        opponent: (home ? m.awayTeam : m.homeTeam).shortName,
        goals: teamGoals(home, m.score.fullTime.home, m.score.fullTime.away),
        state,
      },
    ];
  });
  const table = (standings.find((s) => s.type === "TOTAL")?.table ?? []).map((row) => ({
    position: row.position,
    team: row.team.shortName,
    played: row.playedGames,
    points: row.points,
    own: row.team.id === team.id,
  }));
  return { games, table };
}
