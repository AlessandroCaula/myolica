import { describe, expect, test } from "bun:test";
import { inWeeks, needsMinutes, parseTarget, remaining } from "./target";

// Tuesday 2026-11-03, 10:00 local time.
const now = new Date(2026, 10, 3, 10, 0);
const left = (value: string, at = now) => remaining(parseTarget(value, at)!, at);

describe("parseTarget", () => {
  test("a date, a date with a time, and a yearly date", () => {
    expect(parseTarget("2026-11-30", now)).toEqual({ date: new Date(2026, 10, 30), timed: false });
    expect(parseTarget("2026-12-14 09:00", now)).toEqual({ date: new Date(2026, 11, 14, 9, 0), timed: true });
    expect(parseTarget("12-24", now)).toEqual({ date: new Date(2026, 11, 24), timed: false });
  });

  test("a yearly date that has passed counts to next year; today stays today", () => {
    expect(parseTarget("01-15", now)!.date).toEqual(new Date(2027, 0, 15));
    expect(parseTarget("11-03", now)!.date).toEqual(new Date(2026, 10, 3));
  });

  test("anything else doesn't parse", () => {
    for (const value of ["Christmas", "2026/12/24", "24-12-2026", ""]) expect(parseTarget(value, now)).toBeUndefined();
  });
});

describe("remaining", () => {
  test("days, a single day, today, done", () => {
    expect(left("2026-11-30")).toEqual({ value: "27", unit: "days" });
    expect(left("2026-11-04")).toEqual({ value: "1", unit: "day" });
    expect(left("2026-11-03")).toEqual({ value: "Today", unit: "" });
    expect(left("2026-11-01")).toEqual({ value: "Done", unit: "" });
  });

  test("a time less than a day away counts hours and minutes", () => {
    expect(left("2026-11-03 13:20")).toEqual({ value: "3h", unit: "20m" });
    expect(left("2026-11-03 10:45")).toEqual({ value: "45", unit: "min" });
    expect(left("2026-11-03 09:00")).toEqual({ value: "Done", unit: "" });
  });
});

test("inWeeks only from two weeks on", () => {
  expect(inWeeks(parseTarget("2026-11-10", now)!, now)).toBeUndefined();
  expect(inWeeks(parseTarget("2026-12-24", now)!, now)).toBe("7 weeks 2 days");
  expect(inWeeks(parseTarget("2026-12-01", now)!, now)).toBe("4 weeks");
});

test("needsMinutes only for a time less than a day away", () => {
  expect(needsMinutes(parseTarget("2026-11-03 18:00", now)!, now)).toBe(true);
  expect(needsMinutes(parseTarget("2026-11-04", now)!, now)).toBe(false);
});
