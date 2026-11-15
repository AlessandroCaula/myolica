import { expect, test } from "bun:test";
import { isPlaceZone } from "../sdk/settings";
import { dashboardLocation, localZone } from "./location";

test("a time zone is a place when it's named after a city", () => {
  expect(isPlaceZone("Europe/Copenhagen")).toBe(true);
  expect(isPlaceZone("America/Argentina/Buenos_Aires")).toBe(true);
  expect(isPlaceZone("UTC")).toBe(false);
  expect(isPlaceZone("Etc/GMT+2")).toBe(false);
  // A typed place isn't mistaken for one.
  expect(isPlaceZone("Rome, IT")).toBe(false);
});

test("the location typed in Settings comes first, else this computer's time zone", () => {
  expect(dashboardLocation({ location: "Rome, IT" })).toBe("Rome, IT");
  expect(dashboardLocation({})).toBe(localZone());
  expect(dashboardLocation(undefined)).toBe(localZone());
});
