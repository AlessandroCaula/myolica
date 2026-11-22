import {
  BROWSER_HEADERS,
  type DataOf,
  defineServer,
  fetchJson,
  loadEach,
  parseNamedList,
  type ServerContext,
} from "@myolica/sdk/server";
import { PERIODS, type Period } from "./periods";
import type { StocksSettings } from "./widget";

// Yahoo Finance's chart endpoint: no key, covers stocks, indices (^GSPC) and currencies (EURUSD=X).
// It's unofficial (no published terms; it may change or stop) and answers 429 without a browser-like User-Agent.
// One request per symbol gives the price, today's change and the chosen period's prices.

/** Enough points for a sparkline; longer periods are thinned to this. */
const MAX_POINTS = 60;

interface ChartResponse {
  chart: {
    result?: {
      meta: {
        symbol: string;
        shortName?: string;
        currency?: string;
        regularMarketPrice: number;
        /** Today's change in percent (-0.14 = -0.14%), whatever the period. */
        regularMarketChangePercent?: number;
        /** The last price before the period starts. */
        chartPreviousClose?: number;
        priceHint?: number;
      };
      indicators: { quote: { close: (number | null)[] }[] };
    }[];
    error?: { description?: string } | null;
  };
}

/** At most `max` values, evenly spread, keeping the first and the last. */
function thin(values: number[], max: number): number[] {
  if (values.length <= max) return values;
  const step = (values.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => values[Math.round(i * step)]!);
}

const fraction = (from: number, to: number) => Number(((to - from) / from).toFixed(4));

async function quote(symbol: string, period: Period, signal: AbortSignal) {
  const { range, interval } = PERIODS[period];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
  const result = (await fetchJson<ChartResponse>(url, signal, BROWSER_HEADERS)).chart.result?.[0];
  if (!result) throw new Error(`Unknown symbol ${symbol}`);
  const { meta } = result;
  const decimals = meta.priceHint ?? 2;
  const round = (n: number) => Number(n.toFixed(decimals));
  const prices = (result.indicators.quote[0]?.close ?? []).filter((n): n is number => n !== null);
  const start = meta.chartPreviousClose ?? prices[0] ?? meta.regularMarketPrice;
  const sincePeriodStart = fraction(start, meta.regularMarketPrice);
  return {
    symbol: meta.symbol,
    name: meta.shortName ?? meta.symbol,
    currency: meta.currency ?? "",
    decimals,
    price: round(meta.regularMarketPrice),
    /** Today's change, as a fraction. */
    change:
      meta.regularMarketChangePercent === undefined
        ? sincePeriodStart
        : Number((meta.regularMarketChangePercent / 100).toFixed(4)),
    /** Change over the whole period, as a fraction (the same as `change` for Today). */
    periodChange: sincePeriodStart,
    /** The period's prices, oldest first. */
    history: thin(prices, MAX_POINTS).map(round),
  };
}

const server = defineServer({
  interval: "5m",
  // An unofficial endpoint: don't push our luck.
  minInterval: "1m",

  async fetch({ settings, signal }: ServerContext<StocksSettings>) {
    const symbols = parseNamedList(settings.symbols);
    if (symbols.length === 0) throw new Error("No symbols set");
    const { loaded, failed } = await loadEach(
      symbols,
      (symbol) => quote(symbol.value, settings.period, signal),
      (symbol) => symbol.name ?? symbol.value,
    );
    // Your own name for a symbol wins over Yahoo's (often truncated) one.
    const quotes = loaded.map(({ item, result }) => ({ ...result, name: item.name ?? result.name }));
    // The period travels with the data, so the labels always match the prices shown.
    return { period: settings.period, quotes, failed };
  },
});

export default server;
export type StocksData = DataOf<typeof server>;
