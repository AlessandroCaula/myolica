import { describe, expect, test } from "bun:test";
import {
  defineSettings,
  formatNamedList,
  isValidSetting,
  parseNamedList,
  rememberedPart,
  resolveSettings,
  settingsOverrides,
  timeZoneCity,
} from "./settings";

const schema = defineSettings({
  place: { type: "string", default: "Copenhagen" },
  days: { type: "number", default: 3, min: 1, max: 7 },
  seconds: { type: "boolean", default: false },
  units: { type: "select", default: "celsius", options: ["celsius", "fahrenheit"] },
  feeds: { type: "list", default: "", item: "feed" },
  zone: { type: "timeZone", default: "" },
});

describe("resolveSettings", () => {
  test("gives the defaults when nothing is set", () => {
    expect(resolveSettings(schema, undefined)).toEqual({
      place: "Copenhagen",
      days: 3,
      seconds: false,
      units: "celsius",
      feeds: "",
      zone: "",
    });
  });

  test("uses valid values and falls back to the default for invalid ones", () => {
    const resolved = resolveSettings(schema, {
      place: "Rome",
      days: 99,
      units: "kelvin",
      zone: "Europe/Rome",
      extra: 1,
    });
    expect(resolved.place).toBe("Rome");
    expect(resolved.days).toBe(3);
    expect(resolved.units).toBe("celsius");
    expect(resolved.zone).toBe("Europe/Rome");
    expect("extra" in resolved).toBe(false);
  });
});

describe("isValidSetting", () => {
  test("numbers must be finite and inside their range", () => {
    expect(isValidSetting(schema.days, 7)).toBe(true);
    expect(isValidSetting(schema.days, 0)).toBe(false);
    expect(isValidSetting(schema.days, Number.NaN)).toBe(false);
    expect(isValidSetting(schema.days, "3")).toBe(false);
  });

  test("a select takes only its options, a time zone only real zones (or empty)", () => {
    expect(isValidSetting(schema.units, "fahrenheit")).toBe(true);
    expect(isValidSetting(schema.units, "kelvin")).toBe(false);
    expect(isValidSetting(schema.zone, "")).toBe(true);
    expect(isValidSetting(schema.zone, "America/Argentina/Buenos_Aires")).toBe(true);
    expect(isValidSetting(schema.zone, "Europe")).toBe(false);
  });
});

describe("settingsOverrides", () => {
  test("keeps only the values that differ from the defaults", () => {
    const values = { ...resolveSettings(schema, undefined), place: "Rome" };
    expect(settingsOverrides(schema, values)).toEqual({ place: "Rome" });
  });

  test("is undefined when everything is at its default", () => {
    expect(settingsOverrides(schema, resolveSettings(schema, undefined))).toBeUndefined();
  });
});

describe("rememberedPart", () => {
  const withContent = defineSettings({
    title: { type: "string", default: "" },
    text: { type: "string", default: "", hidden: true },
  });
  test("leaves out the widget's content (hidden settings)", () => {
    expect(rememberedPart(withContent, { title: "Shopping", text: "milk" })).toEqual({ title: "Shopping" });
  });
  test("is undefined when only content is left", () => {
    expect(rememberedPart(withContent, { text: "milk" })).toBeUndefined();
  });
});

describe("named lists", () => {
  test("reads items, with an optional name before ': '", () => {
    expect(parseNamedList("DR: https://dr.dk/rss; https://bbc.co.uk/rss ; Apple: AAPL;;")).toEqual([
      { name: "DR", value: "https://dr.dk/rss" },
      { value: "https://bbc.co.uk/rss" },
      { name: "Apple", value: "AAPL" },
    ]);
  });

  test("a value with ':' but no ': ' isn't split (URLs, tickers)", () => {
    expect(parseNamedList("EURDKK=X; https://a.example:8080/feed")).toEqual([
      { value: "EURDKK=X" },
      { value: "https://a.example:8080/feed" },
    ]);
  });

  test("written back as it was read", () => {
    const text = "World: Global; Italy; UK: gb";
    expect(formatNamedList(parseNamedList(text))).toBe(text);
  });

  test("drops empty rows and takes out what would split an item", () => {
    expect(formatNamedList([{ name: "A; B", value: "x;y" }, { value: " " }, { name: "C: D", value: "z" }])).toBe(
      "A B: x y; C D: z",
    );
  });
});

test("timeZoneCity names a zone by its city", () => {
  expect(timeZoneCity("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
  expect(timeZoneCity("UTC")).toBe("UTC");
});
