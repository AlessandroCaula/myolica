// Energy-Charts (Fraunhofer ISE), no key: day-ahead spot prices for every European bidding zone, in 15-minute
// steps. Tomorrow's prices are published around 13:00. The spot price is what the electricity itself costs;
// grid tariffs, taxes and VAT come on top and differ by country and company, so they're left out.
// The licence depends on the zone (see api.energy-charts.info): SMARD's German zones are CC BY 4.0, the others are
// for private and internal use only.
// Prices are in euro for every zone; the zone's own currency comes from the European Central Bank's daily
// reference rate, through the Frankfurter API (no key).

import { type DataOf, defineServer, fetchJson, HttpError, localZone, type ServerContext } from "@myolica/sdk/server";
import { demo } from "./demo";
import type { ElectricitySettings } from "./widget";
import { AUTO_ZONE, countryForTimeZone, currencyOf, zoneFor } from "./zones";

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

/** How long an exchange rate is kept: the ECB publishes once per working day, around 16:00 CET. */
const RATE_MS = 6 * HOUR;

interface Rates {
  date: string;
  /** Currency → units of it for 1 euro. */
  rates: Record<string, number>;
}

/** The latest rates, shared by all electricity widgets: one request every `RATE_MS` at most. */
let rates: { at: number; value: Promise<Rates> } | undefined;

/** Its own timeout, not a widget's signal: one widget cancelling must not fail the others waiting on it. */
function latestRates(): Promise<Rates> {
  if (!rates || Date.now() - rates.at > RATE_MS) {
    const value = fetchJson<Rates>("https://api.frankfurter.dev/v1/latest?base=EUR", AbortSignal.timeout(15_000));
    rates = { at: Date.now(), value };
    // A failed request is tried again next time, not kept for hours.
    value.catch(() => (rates = undefined));
  }
  return rates.value;
}

/**
 * The unit to show prices in, and how to turn EUR/MWh into it. In euro, cents/kWh (EUR/MWh ÷ 10); in another
 * currency, units/kWh ("PLN/kWh"), the way its own price sites show them. Without a rate, euro, saying why.
 */
async function unitFor(zone: string, inEuro: boolean) {
  const euro = { unit: "€ cent/kWh", perMWh: 0.1 };
  const currency = currencyOf(zone);
  if (inEuro || currency === "EUR") return { ...euro, note: "" };
  const latest = await latestRates().catch(() => undefined);
  const rate = latest?.rates[currency];
  if (!latest || rate === undefined) {
    return {
      ...euro,
      note: latest ? `No exchange rate for ${currency}: shown in euro` : "Exchange rate unavailable: shown in euro",
    };
  }
  return {
    unit: `${currency}/kWh`,
    perMWh: rate / 1000,
    note: `ECB rate of ${latest.date}: 1 EUR = ${rate} ${currency}`,
  };
}

/** What the widget shows: a zone's hourly prices. */
export interface Result {
  zone: { code: string; name: string };
  /** "€ cent/kWh" or "PLN/kWh". */
  unit: string;
  /** Where the exchange rate came from, or why there's none ("" in euro). */
  note: string;
  /** From the start of today, one per hour, in `unit`, 4 decimals. */
  hours: { time: number; price: number }[];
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

  async fetch({ settings, signal }: ServerContext<ElectricitySettings>): Promise<Result> {
    const chosen = settings.zone === AUTO_ZONE ? countryForTimeZone(localZone()) : settings.zone;
    if (!chosen) throw new Error("Prices are for Europe: pick a country in the widget's settings");
    const zone = zoneFor(chosen);
    const now = Date.now();
    // Through the day after tomorrow, so tomorrow is included whether `end` counts or not.
    const params = new URLSearchParams({ bzn: zone.code, start: localDate(now), end: localDate(now + 2 * DAY) });
    const url = `https://api.energy-charts.info/price?${params}`;
    const prices = await oneAtATime(() => fetchJson<Prices>(url, signal)).catch((err) => {
      // A zone Energy-Charts no longer serves is a 400.
      if (err instanceof HttpError && err.status === 400) throw new Error(`No prices for ${chosen}`);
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
    const { unit, perMWh, note } = await unitFor(zone.code, settings.currency === "euro");
    return {
      zone,
      unit,
      note,
      hours: [...hours].map(([time, quarters]) => ({
        time,
        price: Math.round((quarters.reduce((a, b) => a + b, 0) / quarters.length) * perMWh * 10_000) / 10_000,
      })),
    };
  },
  demo,
});

export default server;
export type ElectricityData = DataOf<typeof server>;
