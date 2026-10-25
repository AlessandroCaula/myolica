// Energy-Charts (Fraunhofer ISE), no key: day-ahead spot prices for every European bidding zone, in 15-minute
// steps. Tomorrow's prices are published around 13:00. The spot price is what the electricity itself costs;
// grid tariffs, taxes and VAT come on top and differ by country and company, so they're left out.
// Some zones' data is for private use only (see api.energy-charts.info): fine for a personal dashboard.

import { defineServer, fetchJson, HttpError, type DataOf, type ServerContext } from "@myolica/sdk/server";
import type { ElectricitySettings } from "./widget";
import { zoneFor } from "./zones";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Pause between two requests: Energy-Charts answers "Too Many Requests" to a few at once. */
const GAP_MS = 3_000;

interface Prices {
  unix_seconds: number[];
  price: (number | null)[];
}

let queue: Promise<unknown> = Promise.resolve();

/** Runs the widgets' requests one at a time, `GAP_MS` apart (several electricity widgets start together). */
function oneAtATime<T>(request: () => Promise<T>): Promise<T> {
  const result = queue.then(request);
  queue = result.catch(() => {}).then(() => Bun.sleep(GAP_MS));
  return result;
}

/** "2026-10-25" for a time, in this computer's time zone. */
const localDate = (time: number) => new Date(time).toLocaleDateString("sv");

const server = defineServer({
  // Tomorrow's prices are published around 13:00: every 3 hours shows them in the afternoon, to plan the evening.
  interval: "3h",
  // Prices don't change faster than this; it's also the first retry after an error.
  minInterval: "15m",
  // Room to wait for the other electricity widgets' requests.
  timeout: "1m",

  async fetch({ settings, signal }: ServerContext<ElectricitySettings>) {
    const zone = zoneFor(settings.zone);
    const now = Date.now();
    // Through the day after tomorrow, so tomorrow is included whether `end` counts or not.
    const params = new URLSearchParams({ bzn: zone.code, start: localDate(now), end: localDate(now + 2 * DAY) });
    const url = `https://api.energy-charts.info/price?${params}`;
    const prices = await oneAtATime(() => fetchJson<Prices>(url, signal)).catch((err) => {
      // An unknown zone is a 400 with a plain-text explanation.
      if (err instanceof HttpError && err.status === 400) throw new Error(`Unknown price zone "${settings.zone}"`);
      if (err instanceof HttpError && err.status === 429) throw new Error("Energy-Charts is busy, trying again soon");
      throw err;
    });

    // Hourly averages: a quarter-hour is too fine to plan by.
    const hours = new Map<number, number[]>();
    prices.unix_seconds.forEach((seconds, i) => {
      const price = prices.price[i];
      if (price == null) return;
      const time = seconds * 1000;
      const hour = time - (time % HOUR);
      const quarters = hours.get(hour) ?? [];
      quarters.push(price);
      hours.set(hour, quarters);
    });
    if (hours.size === 0) throw new Error(`No prices for ${zone.name}`);
    return {
      zone,
      /** From the start of today, one per hour: euro cents/kWh (EUR/MWh ÷ 10), 2 decimals. */
      hours: [...hours].map(([time, quarters]) => ({
        time,
        price: Math.round((quarters.reduce((a, b) => a + b, 0) / quarters.length) * 10) / 100,
      })),
    };
  },
});

export default server;
export type ElectricityData = DataOf<typeof server>;
