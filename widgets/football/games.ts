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
export function findByName<T>(teams: readonly T[], query: string, namesOf: (team: T) => (string | undefined)[]): T | undefined {
  const q = query.trim().toLowerCase();
  const names = (team: T) => namesOf(team).flatMap((name) => (name ? [name.toLowerCase()] : []));
  return teams.find((t) => names(t).includes(q)) ?? teams.find((t) => names(t).some((name) => name.includes(q)));
}

/**
 * Remembers each finished search, shared by all instances (two "Inter" widgets search once, even at the same
 * time). A failed search is forgotten, so it's retried on the next update.
 */
export function rememberSearches<T>(search: (query: string, signal: AbortSignal) => Promise<T>) {
  const searches = new Map<string, Promise<T>>();
  return (query: string, signal: AbortSignal): Promise<T> => {
    const key = query.trim().toLowerCase();
    let pending = searches.get(key);
    if (!pending) {
      pending = search(key, signal);
      searches.set(key, pending);
      pending.catch(() => searches.delete(key));
    }
    return pending;
  };
}

/** Goals from the team's side, or undefined when either score is missing. */
export function teamGoals(home: boolean, homeGoals: number | null | undefined, awayGoals: number | null | undefined) {
  if (homeGoals == null || awayGoals == null) return undefined;
  return home ? ([homeGoals, awayGoals] as const) : ([awayGoals, homeGoals] as const);
}

/** "UEFA Champions League" → "Champions League", "Italian Serie A" → "Serie A". */
export const shortCompetition = (name: string) =>
  name.replace(/^(UEFA|Italian|English|Spanish|German|French|Dutch|Portuguese|Brazilian) /, "");
