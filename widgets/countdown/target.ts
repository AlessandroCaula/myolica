// The countdown's date without UI: parsing the setting and how much time is left.

export interface Target {
  /** When it happens (local time). */
  date: Date;
  /** Whether a time of day was given (otherwise it counts whole days). */
  timed: boolean;
}

const DAY_MS = 86_400_000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Calendar days from today to the target's day (negative once it has passed). */
const daysUntil = (target: Target, now: Date) =>
  Math.round((startOfDay(target.date).getTime() - startOfDay(now).getTime()) / DAY_MS);

/**
 * "2026-11-30", "2026-12-14 09:00", or "12-24" (repeats every year: counts to the next one).
 * Undefined when it doesn't parse.
 */
export function parseTarget(value: string, now: Date): Target | undefined {
  const match = /^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(value.trim());
  if (!match) return undefined;
  const [, year, month, day, hour, minute] = match;
  const at = (y: number) => new Date(y, Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute ?? 0));
  const date = at(year ? Number(year) : now.getFullYear());
  // A yearly date that has passed this year counts down to next year (on the day itself it's "Today").
  if (!year && date < startOfDay(now)) return { date: at(now.getFullYear() + 1), timed: hour !== undefined };
  return { date, timed: hour !== undefined };
}

/** What's left, split for display: "61" + "days", "Today", "3h" + "20m" when timed and under a day, "Done" once past. */
export function remaining(target: Target, now: Date): { value: string; unit: string } {
  const ms = target.date.getTime() - now.getTime();
  const days = daysUntil(target, now);
  if (days < 0 || (target.timed && ms <= 0)) return { value: "Done", unit: "" };
  if (target.timed && ms < DAY_MS) {
    const minutes = Math.ceil(ms / 60_000);
    return minutes < 60
      ? { value: String(minutes), unit: "min" }
      : { value: `${Math.floor(minutes / 60)}h`, unit: `${minutes % 60}m` };
  }
  if (days === 0) return { value: "Today", unit: "" };
  return { value: String(days), unit: days === 1 ? "day" : "days" };
}

/** "8 weeks 5 days" — the same span in weeks, for dates further than two weeks away. */
export function inWeeks(target: Target, now: Date): string | undefined {
  const days = daysUntil(target, now);
  if (days < 14) return undefined;
  const weeks = Math.floor(days / 7);
  const rest = days % 7;
  return `${weeks} weeks${rest ? ` ${rest} day${rest === 1 ? "" : "s"}` : ""}`;
}

/** Whether the display changes within the minute (a timed target less than a day away). */
export const needsMinutes = (target: Target, now: Date) =>
  target.timed && target.date.getTime() - now.getTime() < DAY_MS;
