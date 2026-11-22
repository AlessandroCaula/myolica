// Calendar arithmetic without UI: the days of a week, the weeks of a month, ISO week numbers.
// Dates are built from local year/month/day, so daylight-saving changes never shift a day.

export type WeekStart = "Monday" | "Sunday";

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export const isWeekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6;

/** The 7 days of the week that contains `date`. */
export function weekOf(date: Date, start: WeekStart): Date[] {
  const offset = (date.getDay() - (start === "Monday" ? 1 : 0) + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - offset));
}

/** The weeks (rows of 7 days) that cover `date`'s month: 4 to 6 of them. */
export function monthWeeks(date: Date, start: WeekStart): Date[][] {
  const weeks = [weekOf(new Date(date.getFullYear(), date.getMonth(), 1), start)];
  for (;;) {
    const next = addDays(weeks.at(-1)![6]!, 1);
    if (next.getMonth() !== date.getMonth()) return weeks;
    weeks.push(weekOf(next, start));
  }
}

/** ISO 8601 week number (weeks start on Monday; week 1 holds the year's first Thursday), as used in most of Europe. */
function isoWeek(date: Date): number {
  const thursday = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + 3 - ((date.getDay() + 6) % 7)),
  );
  const firstDay = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - firstDay) / 86_400_000 / 7) + 1;
}

/** A week row's number: the ISO week of its Monday (every row has one, whichever day it starts on). */
export const rowWeek = (week: Date[]) => isoWeek(week.find((day) => day.getDay() === 1)!);
