import { describe, expect, test } from "bun:test";
import { sunDay } from "./sun";

const HOUR = 3_600;
const COPENHAGEN = [55.676, 12.568] as const;
const TROMSO = [69.649, 18.956] as const;
const hourUtc = (ms: number) => new Date(ms).getUTCHours() + new Date(ms).getUTCMinutes() / 60;

describe("sunDay", () => {
  test("Copenhagen in early November: sunrise around 06:20 UTC, sunset around 15:25 UTC", () => {
    const sun = sunDay(Date.UTC(2026, 10, 3), ...COPENHAGEN);
    expect(hourUtc(sun.rise!)).toBeCloseTo(6.33, 0);
    expect(hourUtc(sun.set!)).toBeCloseTo(15.45, 0);
    expect(sun.dawn!).toBeLessThan(sun.rise!);
    expect(sun.dusk!).toBeGreaterThan(sun.set!);
  });

  test("the day lengths of Copenhagen's solstices (about 17.5 h and 7 h)", () => {
    expect(sunDay(Date.UTC(2026, 5, 21), ...COPENHAGEN).length / HOUR).toBeCloseTo(17.6, 0);
    expect(sunDay(Date.UTC(2026, 11, 21), ...COPENHAGEN).length / HOUR).toBeCloseTo(7.0, 0);
  });

  test("about 12 hours at the equator", () => {
    expect(sunDay(Date.UTC(2026, 2, 20), 0, 0).length / HOUR).toBeCloseTo(12.1, 0);
  });

  test("Tromsø: polar night in December, midnight sun in June", () => {
    const winter = sunDay(Date.UTC(2026, 11, 15), ...TROMSO);
    expect(winter.rise).toBeUndefined();
    expect(winter.length).toBe(0);
    const summer = sunDay(Date.UTC(2026, 5, 21), ...TROMSO);
    expect(summer.rise).toBeUndefined();
    expect(summer.length).toBe(24 * HOUR);
  });
});
