import { expect, test } from "bun:test";
import { pickMatch } from "./places";

const at = (name: string, timezone: string) => ({ name, latitude: 0, longitude: 0, timezone });

test("a time zone's city is the one in that zone, not a namesake listed first", () => {
  const matches = [at("Perth", "Europe/London"), at("Perth", "Australia/Perth")];
  expect(pickMatch(matches, "Australia/Perth")!.timezone).toBe("Australia/Perth");
  // A typed place takes the first match; so does a zone with no match in it.
  expect(pickMatch(matches)!.timezone).toBe("Europe/London");
  expect(pickMatch(matches, "Asia/Tokyo")!.timezone).toBe("Europe/London");
});
