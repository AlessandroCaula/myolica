// The European Central Bank's reference rates, through the Frankfurter API (no key): 30 currencies, published
// once per working day around 16:00 CET. One request gives the last 30 days for every currency of the widget;
// the page works out conversions and the other directions (USD → EUR) itself.

import {
  type DataOf,
  defineServer,
  fetchJson,
  HttpError,
  parseNamedList,
  type ServerContext,
} from "@myolica/sdk/server";
import type { CurrencySettings } from "./widget";

const DAYS = 30;

interface Rates {
  base: string;
  /** Working day (YYYY-MM-DD) → currency → units of it for 1 `base`. */
  rates: Record<string, Record<string, number>>;
}

const server = defineServer({
  // The rates change once a working day, around 16:00 CET: every 3 hours shows them soon after.
  interval: "3h",
  minInterval: "15m",

  async fetch({ settings, signal }: ServerContext<CurrencySettings>) {
    const base = settings.from;
    const wanted = parseNamedList(settings.currencies)
      .map(({ value }) => value.toUpperCase())
      .filter((code) => code !== base);
    if (wanted.length === 0) throw new Error("No currencies set");
    // A layout file edited by hand can list codes the dropdown doesn't offer.
    const unknown = () => new Error(`Unknown currencies: ${wanted.join(", ")}`);

    const start = new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10);
    const params = new URLSearchParams({ base, symbols: wanted.join(",") });
    const url = `https://api.frankfurter.dev/v1/${start}..?${params}`;
    // Unknown codes are left out of the answer, and a request with nothing but unknown ones is a 404.
    const { rates } = await fetchJson<Rates>(url, signal).catch((err) => {
      throw err instanceof HttpError && err.status === 404 ? unknown() : err;
    });

    const days = Object.keys(rates).sort();
    const latest = rates[days.at(-1) ?? ""] ?? {};
    const found = wanted.filter((code) => latest[code] !== undefined);
    if (found.length === 0) throw unknown();
    return {
      base,
      /** The day of the latest rates (the ECB doesn't publish on weekends and holidays). */
      date: days.at(-1) ?? "",
      currencies: found.map((code) => ({
        code,
        /** Units of `code` for 1 `base`, one per working day, oldest first; the last is today's rate. */
        history: days.flatMap((day) => (rates[day]?.[code] === undefined ? [] : [rates[day]![code]!])),
      })),
      failed: wanted.filter((code) => !found.includes(code)),
    };
  },
});

export default server;
export type CurrencyData = DataOf<typeof server>;
