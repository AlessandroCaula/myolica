import { defineServer, fetchJson, loadEach, parseNamedList, type DataOf, type ServerContext } from "@myolica/sdk/server";
import type { StocksSettings } from "./widget";

// Yahoo Finance's chart endpoint: no key, covers stocks, indices (^OMXC25) and currencies (EURDKK=X).
// It's unofficial (fine for a personal dashboard) and answers 429 without a browser-like User-Agent.
const HEADERS = { "User-Agent": "Mozilla/5.0 (Macintosh) Myolica" };

interface ChartResponse {
  chart: {
    result?: {
      meta: {
        symbol: string;
        shortName?: string;
        currency?: string;
        regularMarketPrice: number;
        chartPreviousClose: number;
        priceHint?: number;
      };
      indicators: { quote: { close: (number | null)[] }[] };
    }[];
    error?: { description?: string } | null;
  };
}

async function quote(symbol: string, signal: AbortSignal) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=15m`;
  const result = (await fetchJson<ChartResponse>(url, signal, HEADERS)).chart.result?.[0];
  if (!result) throw new Error(`Unknown symbol ${symbol}`);
  const { meta } = result;
  const decimals = meta.priceHint ?? 2;
  const round = (n: number) => Number(n.toFixed(decimals));
  return {
    symbol: meta.symbol,
    name: meta.shortName ?? meta.symbol,
    currency: meta.currency ?? "",
    decimals,
    price: round(meta.regularMarketPrice),
    /** Change since the previous close, as a fraction. */
    change: Number(((meta.regularMarketPrice - meta.chartPreviousClose) / meta.chartPreviousClose).toFixed(4)),
    /** Today's prices every 15 min, oldest first. */
    today: (result.indicators.quote[0]?.close ?? []).filter((n): n is number => n !== null).map(round),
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
      (symbol) => quote(symbol.value, signal),
      (symbol) => symbol.name ?? symbol.value,
    );
    // Your own name for a symbol wins over Yahoo's (often truncated) one.
    const quotes = loaded.map(({ item, result }) => ({ ...result, name: item.name ?? result.name }));
    return { quotes, failed };
  },
});

export default server;
export type StocksData = DataOf<typeof server>;
