import { type DataOf, defineServer, findPlace, type ServerContext } from "@myolica/sdk/server";
import { sunDay } from "./sun";
import type { DaylightSettings } from "./widget";

const DAY_MS = 86_400_000;

/** Today's date where the place is, as 00:00 UTC of that date (what `sunDay` takes). */
function localToday(timeZone: string): number {
  const [year, month, day] = new Date().toLocaleDateString("en-CA", { timeZone }).split("-").map(Number);
  return Date.UTC(year!, month! - 1, day!);
}

/** The next solstice (approximately the 21st of June or December) and that day's daylight. */
function nextSolstice(today: number, latitude: number, longitude: number) {
  const year = new Date(today).getUTCFullYear();
  const date = [Date.UTC(year, 5, 21), Date.UTC(year, 11, 21), Date.UTC(year + 1, 5, 21)].find((d) => d >= today)!;
  return { date, length: sunDay(date, latitude, longitude).length };
}

const server = defineServer({
  // Everything is calculated here; the place is looked up online once. Frequent enough to switch to the new day
  // soon after midnight.
  interval: "15m",

  async fetch({ settings, signal, location }: ServerContext<DaylightSettings>) {
    const place = settings.location.trim() || location;
    if (!place) throw new Error("Set your location in Settings → General");
    const { name, latitude, longitude, timeZone } = await findPlace(place, signal);
    const today = localToday(timeZone);
    return {
      place: name,
      timeZone,
      /** Today at the place, as 00:00 UTC of its date. */
      date: today,
      today: sunDay(today, latitude, longitude),
      tomorrow: sunDay(today + DAY_MS, latitude, longitude),
      /** Yesterday's daylight in seconds, for the change. */
      yesterday: sunDay(today - DAY_MS, latitude, longitude).length,
      solstice: nextSolstice(today, latitude, longitude),
    };
  },
});

export default server;
export type DaylightData = DataOf<typeof server>;
