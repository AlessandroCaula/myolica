import { describe, expect, test } from "bun:test";
import { readPeriods } from "./progress";

// Wednesday 2026-11-04, 18:00 local time.
const now = new Date(2026, 10, 4, 18, 0);

describe("readPeriods", () => {
  test("the built-in periods, how far along they are and their squares", () => {
    const { periods, invalid } = readPeriods("Day; Week; Month; Year", now, "Monday");
    expect(invalid).toEqual([]);
    expect(periods.map((p) => [p.name, Math.round(p.fraction * 1000) / 1000, p.squares])).toEqual([
      ["Day", 0.75, 24],
      // Monday 00:00 to now: 2 days 18 h of 7 days.
      ["Week", Math.round((66 / 168) * 1000) / 1000, 7],
      // 3 days 18 h of November's 30 days.
      ["Month", Math.round((90 / 720) * 1000) / 1000, 30],
      ["Year", expect.any(Number), 52],
    ]);
    expect(periods[0]!.left).toBe("6h left");
  });

  test("a week starting on Sunday has gone further by Wednesday", () => {
    const monday = readPeriods("Week", now, "Monday").periods[0]!.fraction;
    const sunday = readPeriods("Week", now, "Sunday").periods[0]!.fraction;
    expect(sunday).toBeGreaterThan(monday);
  });

  test("an own span, named, with its end day included", () => {
    const { periods } = readPeriods("Semester: 2026-09-01 to 2026-12-18", now, "Monday");
    expect(periods[0]!.name).toBe("Semester");
    expect(periods[0]!.left).toBe("44 days left");
  });

  test("a span not started yet, and one that's over", () => {
    const [future, past] = readPeriods("2027-01-10 to 2027-02-01; 2026-01-01 to 2026-02-01", now, "Monday").periods;
    expect(future!.fraction).toBe(0);
    expect(future!.left).toStartWith("Starts in");
    expect(past!.fraction).toBe(1);
    expect(past!.left).toBe("Done");
  });

  test("names what it can't read, and still shows the rest", () => {
    const { periods, invalid } = readPeriods("Year; Decade; Exams: 2026-12-01 to 2026-11-01", now, "Monday");
    expect(periods.map((p) => p.name)).toEqual(["Year"]);
    expect(invalid).toEqual(["Decade", "Exams: 2026-12-01 to 2026-11-01"]);
  });

  test("a built-in period can be renamed and is written in any case", () => {
    expect(readPeriods("Anno: year; day", now, "Monday").periods.map((p) => p.name)).toEqual(["Anno", "Day"]);
  });
});
