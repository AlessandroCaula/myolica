// What both data sources (football-data.org, ESPN) produce, and the parts they share.

/** A match seen from the followed team's side. */
export interface Game {
  time: number;
  /** Short competition name, e.g. "Serie A", "Champions League". */
  competition: string;
  home: boolean;
  opponent: string;
  /** [team's goals, opponent's goals], once the match has started. */
  goals?: readonly [number, number];
  state: "upcoming" | "live" | "finished";
}

export interface Standing {
  position: number;
  team: string;
  played: number;
  points: number;
  own: boolean;
}

export interface TeamData {
  /** The team's matches around today, any order. */
  games: Game[];
  /** The whole table of the team's league. */
  table: Standing[];
}

/** The team the user means: one of its names matches exactly, otherwise one contains what they typed. */
export function findByName<T>(
  teams: readonly T[],
  query: string,
  namesOf: (team: T) => (string | undefined)[],
): T | undefined {
  const q = query.trim().toLowerCase();
  const names = (team: T) => namesOf(team).flatMap((name) => (name ? [name.toLowerCase()] : []));
  return teams.find((t) => names(t).includes(q)) ?? teams.find((t) => names(t).some((name) => name.includes(q)));
}

/** Goals from the team's side, or undefined when either score is missing. */
export function teamGoals(home: boolean, homeGoals: number | null | undefined, awayGoals: number | null | undefined) {
  if (homeGoals == null || awayGoals == null) return undefined;
  return home ? ([homeGoals, awayGoals] as const) : ([awayGoals, homeGoals] as const);
}

/** The European cups by their usual short names: written out, they push the opponent off the row. */
const ABBREVIATIONS: Record<string, string> = {
  "Champions League": "CL",
  "Europa League": "EL",
  "Conference League": "ECL",
  "Europa Conference League": "ECL",
};

/** "UEFA Champions League" → "CL", "Italian Serie A" → "Serie A". */
export function shortCompetition(name: string) {
  const short = name.replace(/^(UEFA|Italian|English|Spanish|German|French|Dutch|Portuguese|Brazilian) /, "");
  return ABBREVIATIONS[short] ?? short;
}
