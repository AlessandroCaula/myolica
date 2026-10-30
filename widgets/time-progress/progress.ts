// Time progress without UI: reading the periods setting, how far into each period we are, and how many squares
// it's cut into.

import { formatDuration, parseNamedList } from "@myolica/sdk";

export type WeekStart = "Monday" | "Sunday";

export interface Progress {
  name: string;
  /** How much of the period has passed, 0–1. */
  fraction: number;
  /** The period cut into equal slices (hours of a day, days of a month, weeks of a year…), at most 60. */
  squares: number;
  /** "65 days left", "11h 12m left", "Starts in 4 days", "Done". */
  left: string;
}

const DAY_MS = 86_400_000;
const MAX_SQUARES = 60;
/** What one square can stand for, shortest first: the first that keeps a period at most 60 squares wins. */
const UNITS_MS = [3_600_000, DAY_MS, 7 * DAY_MS, 30.44 * DAY_MS, 365.25 * DAY_MS];

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** The built-in periods around `now`: [start, end), local time. */
function builtIn(name: string, now: Date, weekStart: WeekStart): [Date, Date] | undefined {
  const today = addDays(now, 0);
  switch (name.toLowerCase()) {
    case "day":
      return [today, addDays(today, 1)];
    case "week": {
      const start = addDays(today, -((today.getDay() - (weekStart === "Monday" ? 1 : 0) + 7) % 7));
      return [start, addDays(start, 7)];
    }
    case "month":
      return [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 1)];
    case "year":
      return [new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1)];
  }
}

/** "2026-09-01 to 2026-12-18" (the end day included). */
function span(value: string): [Date, Date] | undefined {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})\s+(?:to|–|—)\s+(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (!match) return undefined;
  const [y1, m1, d1, y2, m2, d2] = match.slice(1).map(Number) as [number, number, number, number, number, number];
  const start = new Date(y1, m1 - 1, d1);
  const end = new Date(y2, m2 - 1, d2 + 1);
  return end > start ? [start, end] : undefined;
}

function leftText(start: Date, end: Date, now: Date): string {
  if (now < start) return `Starts in ${formatDuration((start.getTime() - now.getTime()) / 1000)}`;
  const ms = end.getTime() - now.getTime();
  if (ms <= 0) return "Done";
  return ms >= 2 * DAY_MS ? `${Math.floor(ms / DAY_MS)} days left` : `${formatDuration(ms / 1000)} left`;
}

/**
 * The periods to show, in the setting's order: "Day; Week; Month; Year; Semester: 2026-09-01 to 2026-12-18".
 * Entries that don't parse are returned in `invalid`, so the widget can say which.
 */
export function readPeriods(setting: string, now: Date, weekStart: WeekStart) {
  const periods: Progress[] = [];
  const invalid: string[] = [];
  for (const { name, value } of parseNamedList(setting)) {
    // A name only labels the period ("Anno: Year" works too); the value says which one it is.
    const range = builtIn(value, now, weekStart) ?? span(value);
    if (!range) {
      invalid.push(name ? `${name}: ${value}` : value);
      continue;
    }
    const [start, end] = range;
    const length = end.getTime() - start.getTime();
    const unit = UNITS_MS.find((ms) => Math.round(length / ms) <= MAX_SQUARES) ?? UNITS_MS.at(-1)!;
    periods.push({
      name: name ?? value[0]!.toUpperCase() + value.slice(1).toLowerCase(),
      fraction: Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / length)),
      squares: Math.max(1, Math.min(MAX_SQUARES, Math.round(length / unit))),
      left: leftText(start, end, now),
    });
  }
  return { periods, invalid };
}
