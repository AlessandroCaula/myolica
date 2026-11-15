import { describe, expect, test } from "bun:test";
import { AUTO_ZONE, countryForTimeZone, currencyOf, ZONE_OPTIONS, zoneFor, zoneLabel } from "./zones";

describe("zoneFor", () => {
  test("a country is its capital's zone, named as typed", () => {
    expect(zoneFor("denmark")).toEqual({ code: "DK2", name: "Denmark" });
    expect(zoneFor(" Italy ").name).toBe("Italy");
  });
  test("a zone code in any case", () => {
    expect(zoneFor("dk1")).toEqual({ code: "DK1", name: "DK1" });
  });
});

test("currencyOf: the zone's country's currency, euro for the others", () => {
  expect(currencyOf("DK1")).toBe("DKK");
  expect(currencyOf("SE3")).toBe("SEK");
  expect(currencyOf("DE-LU")).toBe("EUR");
});

describe("the settings dropdown", () => {
  test("a country's zones sort together", () => {
    expect(zoneLabel("Denmark")).toBe("Denmark · DK2");
    expect(zoneLabel("DK1")).toBe("Denmark · DK1");
  });
  test("every choice is a zone the widget knows, after the automatic one", () => {
    expect(ZONE_OPTIONS[0]).toBe(AUTO_ZONE);
    for (const option of ZONE_OPTIONS.slice(1)) expect(zoneFor(option).code).toMatch(/^[A-Z]{2}/);
  });
});

describe("the automatic choice", () => {
  test("the country of the computer's time zone, when it has prices", () => {
    expect(countryForTimeZone("Europe/Copenhagen")).toBe("Denmark");
    expect(zoneFor(countryForTimeZone("Europe/Rome")!).code).toBe("IT-Centre-South");
    expect(countryForTimeZone("America/New_York")).toBeUndefined();
    expect(countryForTimeZone(undefined)).toBeUndefined();
  });
});
