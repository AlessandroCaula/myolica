import { describe, expect, test } from "bun:test";
import { parseDuration } from "./duration";
import { formatAge, formatBytes, formatChange, formatDuration, formatPercent, formatTime, localDay } from "./format";

describe("formatBytes", () => {
  test("binary units, whole bytes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(16 * 1024 ** 3, 0)).toBe("16 GB");
  });
});

describe("formatDuration", () => {
  test("the two largest units", () => {
    expect(formatDuration(93_784)).toBe("1d 2h");
    expect(formatDuration(3_660)).toBe("1h 1m");
    expect(formatDuration(7_200)).toBe("2h");
  });
  test("under a minute", () => {
    expect(formatDuration(30)).toBe("<1m");
  });
});

test("formatPercent", () => {
  expect(formatPercent(0.4567)).toBe("46%");
  expect(formatPercent(0.4567, 1)).toBe("45.7%");
});

describe("formatChange", () => {
  test("signed, two decimals below 100%", () => {
    expect(formatChange(0.0123)).toBe(`+${(1.23).toLocaleString(undefined, { minimumFractionDigits: 2 })}%`);
    expect(formatChange(0)).toBe(`${(0).toLocaleString(undefined, { minimumFractionDigits: 2 })}%`);
  });
  test("whole numbers from 100% on", () => {
    expect(formatChange(4.12)).toBe("+412%");
    expect(formatChange(-1)).toBe("-100%");
  });
});

test("formatAge", () => {
  expect(formatAge(30_000)).toBe("now");
  expect(formatAge(12 * 60_000)).toBe("12 min");
  expect(formatAge(3 * 3_600_000)).toBe("3 h");
  expect(formatAge(50 * 3_600_000)).toBe("2 d");
});

test("localDay is that day in this computer's time zone, whatever the zone", () => {
  const day = localDay("2026-11-03");
  expect([day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([2026, 10, 3]);
});

describe("parseDuration", () => {
  test("every unit", () => {
    expect(parseDuration("500ms")).toBe(500);
    expect(parseDuration("2s")).toBe(2_000);
    expect(parseDuration("1.5m")).toBe(90_000);
    expect(parseDuration("24h")).toBe(86_400_000);
  });
  test("throws on anything else", () => {
    // @ts-expect-error: not a Duration
    expect(() => parseDuration("soon")).toThrow("Invalid duration");
  });
});

test("formatTime is 24-hour, in the time zone asked for", () => {
  const evening = Date.parse("2026-12-29T21:15:00Z");
  expect(formatTime(evening, "UTC")).toMatch(/^21.15$/);
  expect(formatTime(evening, "Asia/Tokyo")).toMatch(/^06.15$/);
  // Midnight is 00, not 24.
  expect(formatTime(new Date("2026-12-29T00:05:00Z"), "UTC")).toMatch(/^00.05$/);
});
