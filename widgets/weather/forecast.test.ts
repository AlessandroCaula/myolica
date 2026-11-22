import { describe, expect, test } from "bun:test";
import { type Hour, hourLabels, rainAmount, rainSummary, unitsForZone, describe as weatherCode } from "./forecast";

/** Hours from 12:00 on, with the given rain in mm. */
const hours = (rain: number[]): Hour[] =>
  rain.map((amount, i) => ({
    hour: (12 + i) % 24,
    rain: amount,
    code: 0,
    isDay: true,
    temperature: 10,
    chance: 0,
    wind: 3,
  }));

describe("rainSummary", () => {
  test("no rain", () => {
    expect(rainSummary(hours([0, 0, 0.05]), "metric")).toEqual({ text: "No rain next 3 h", wet: false });
  });

  test("rain later, with how much", () => {
    expect(rainSummary(hours([0, 0, 1.2, 0.8]), "metric")).toEqual({ text: "Rain 14:00 · 2.0 mm", wet: true });
  });

  test("rain now, and when it comes back", () => {
    expect(rainSummary(hours([0.5, 0.5, 0, 0, 0, 2]), "metric")).toEqual({
      text: "Rain now · 1.0 mm · again 17:00",
      wet: true,
    });
  });

  test("a single dry hour inside a shower doesn't split it", () => {
    expect(rainSummary(hours([1, 0, 1]), "metric")).toEqual({ text: "Rain now · 2.0 mm", wet: true });
  });

  test("in inches with imperial units", () => {
    expect(rainSummary(hours([0, 0, 1.2, 0.8]), "imperial")).toEqual({ text: "Rain 14:00 · 0.08 in", wet: true });
  });
});

test("rain amounts: mm with one decimal below 10, inches with two below 1, never 0.00 for a wet hour", () => {
  expect(rainAmount(2.44, "metric")).toBe("2.4");
  expect(rainAmount(14.6, "metric")).toBe("15");
  expect(rainAmount(2.3, "imperial")).toBe("0.09");
  expect(rainAmount(31, "imperial")).toBe("1.2");
  expect(rainAmount(0.1, "imperial")).toBe("0.01");
});

describe("weather codes", () => {
  test("the night icon after dark, when there is one", () => {
    expect(weatherCode(0, true)).toEqual({ text: "Clear", icon: "☀️" });
    expect(weatherCode(0, false)).toEqual({ text: "Clear", icon: "🌙" });
    expect(weatherCode(3, false).icon).toBe("☁️");
  });
  test("an unknown code still shows something", () => {
    expect(weatherCode(42).text).toBe("Unknown");
  });
});

test("hourLabels: Now, the hour, and the day's name at each midnight", () => {
  const hours = [22, 23, 0, 1].map((hour) => ({ hour }) as Hour);
  expect(hourLabels(hours, ["Thu", "Fri"]).map((l) => l.text)).toEqual(["Now", "23", "Thu", "01"]);
  expect(hourLabels(hours, []).map((l) => l.midnight)).toEqual([false, false, true, false]);
  expect(hourLabels([{ hour: 0 } as Hour], ["Thu"])[0]!.text).toBe("Now");
});

describe("unitsForZone", () => {
  test("imperial in the US (and Liberia, Myanmar), metric elsewhere or without a zone", () => {
    expect(unitsForZone("America/New_York")).toBe("imperial");
    expect(unitsForZone("America/Indiana/Indianapolis")).toBe("imperial");
    expect(unitsForZone("Pacific/Honolulu")).toBe("imperial");
    expect(unitsForZone("America/Toronto")).toBe("metric");
    expect(unitsForZone("Europe/London")).toBe("metric");
    expect(unitsForZone(undefined)).toBe("metric");
  });
});
