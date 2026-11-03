import { describe, expect, test } from "bun:test";
import { monthWeeks, rowWeek, weekOf } from "./dates";

const day = (d: Date) => `${d.getMonth() + 1}-${d.getDate()}`;

describe("weekOf", () => {
  // Wednesday 2026-11-04.
  const wednesday = new Date(2026, 10, 4);
  test("starting on Monday or on Sunday", () => {
    expect(weekOf(wednesday, "Monday").map(day)).toEqual(["11-2", "11-3", "11-4", "11-5", "11-6", "11-7", "11-8"]);
    expect(weekOf(wednesday, "Sunday").map(day)).toEqual(["11-1", "11-2", "11-3", "11-4", "11-5", "11-6", "11-7"]);
  });
  test("a week across a daylight-saving change still has 7 different days", () => {
    // Europe's clocks went back on Sunday 2026-10-25.
    expect(new Set(weekOf(new Date(2026, 9, 25), "Monday").map(day)).size).toBe(7);
  });
});

describe("monthWeeks", () => {
  test("covers the month with whole weeks", () => {
    const weeks = monthWeeks(new Date(2026, 10, 15), "Monday");
    expect(weeks).toHaveLength(6);
    expect(day(weeks[0]![0]!)).toBe("10-26");
    expect(day(weeks.at(-1)![6]!)).toBe("12-6");
  });
  test("a February that starts on Monday takes exactly 4 weeks", () => {
    expect(monthWeeks(new Date(2027, 1, 1), "Monday")).toHaveLength(4);
  });
});

describe("rowWeek", () => {
  test("ISO week numbers, also around the new year", () => {
    expect(rowWeek(weekOf(new Date(2026, 10, 4), "Monday"))).toBe(45);
    // 2026-12-31 is a Thursday: its week is week 53 of 2026.
    expect(rowWeek(weekOf(new Date(2026, 11, 31), "Monday"))).toBe(53);
    // 2027-01-04 is the Monday of week 1.
    expect(rowWeek(weekOf(new Date(2027, 0, 4), "Monday"))).toBe(1);
  });
  test("a row starting on Sunday takes its Monday's week", () => {
    expect(rowWeek(weekOf(new Date(2026, 10, 1), "Sunday"))).toBe(45);
  });
});
