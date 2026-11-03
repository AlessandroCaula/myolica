import { describe, expect, test } from "bun:test";
import { currencyOf, ZONE_OPTIONS, zoneFor, zoneLabel } from "./zones";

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
  test("every choice is a zone the widget knows", () => {
    for (const option of ZONE_OPTIONS) expect(zoneFor(option).code).toMatch(/^[A-Z]{2}/);
  });
});
