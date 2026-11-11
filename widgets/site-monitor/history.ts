// A site's recent checks, kept by the server while a dashboard is open, and the summary the widget shows of them.

/** Checks kept per site: an hour at the default interval of one minute. */
export const HISTORY = 60;

/** One check: the response time in ms, or null when the site was down. */
export type Check = number | null;

export interface Track {
  /** Oldest first, at most `HISTORY`. */
  history: Check[];
  /** When the site went down (ms since 1970), while it's down. */
  downSince?: number;
}

/** The track after one more check. A new object: what the server sends must not share its state. */
export function record(track: Track | undefined, check: Check, now: number): Track {
  const history = [...(track?.history ?? []), check].slice(-HISTORY);
  if (check !== null) return { history };
  return { history, downSince: track?.downSince ?? now };
}

/** The response times of the checks the site was up. */
export const upTimes = (history: readonly Check[]) => history.filter((check): check is number => check !== null);

/** The share of checks the site was up (0–1) and its average response time while up, in ms. */
export function summary(history: readonly Check[]): { uptime: number; average?: number } {
  const times = upTimes(history);
  return {
    uptime: history.length ? times.length / history.length : 1,
    average: times.length ? Math.round(times.reduce((sum, ms) => sum + ms, 0) / times.length) : undefined,
  };
}
