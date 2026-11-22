import {
  Change,
  defineSettings,
  defineWidget,
  FailedNote,
  growingSize,
  type InferSettings,
  QuoteColumn,
  QuoteRow,
  SIZES,
  Sparkline,
  toneOfChange,
} from "@myolica/sdk";
import { PERIOD_NAMES, PERIODS } from "./periods";
import type { StocksData } from "./server";

const settings = defineSettings({
  period: {
    type: "select",
    default: "Today",
    options: PERIOD_NAMES,
    label: "Period",
    description: "What the charts and changes cover: today since the market opened, or a longer time.",
  },
  symbols: {
    type: "list",
    item: "symbol",
    named: true,
    placeholder: "AAPL",
    default: "MSCI World: IWDA.AS; S&P 500: CSPX.AS; Apple: AAPL; Microsoft: MSFT; Nvidia: NVDA",
    label: "Symbols",
    description:
      'Yahoo Finance symbols: stocks ("AAPL"), funds ("IWDA.AS"), indices ("^GSPC"), currencies ("EURUSD=X"). ' +
      'The name is shown instead of the symbol. Example: "Tesla: TSLA".',
  },
});

export type StocksSettings = InferSettings<typeof settings>;

type Quote = StocksData["quotes"][number];

const price = (q: Quote) =>
  q.price.toLocaleString(undefined, { minimumFractionDigits: q.decimals, maximumFractionDigits: q.decimals });

export default defineWidget<StocksData>()({
  title: "Stocks",
  description: "Prices and changes of stocks, funds and currencies, today or over time.",
  source: "Yahoo Finance (unofficial)",
  sizes: SIZES.compactTallRow,
  defaultSize: "large",
  settings,

  // small: the first symbol · medium: one row per symbol, as many as fit (also in a 3×1) · tall: one symbol per
  // row (name, then price and change) · wide (from 4×1): all the symbols side by side, sized to fit · large: + the
  // period's chart per row.
  // With a period other than Today, its change is shown too (in medium, tall and wide instead of today's, for
  // lack of room).
  Component({ data, size }) {
    const label = PERIODS[data.period].short;
    const periodChange = (q: Quote) => label && <Change change={q.periodChange} label={label} />;
    if (size.name === "small") {
      const q = data.quotes[0]!;
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 2, whiteSpace: "nowrap" }}>
          <span className="sdk-muted sdk-ellipsis sdk-text-xs">{q.name}</span>
          <span style={{ fontSize: growingSize("lg", 30, 20), fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
            {price(q)}
          </span>
          <Change change={q.change} />
          {periodChange(q)}
        </div>
      );
    }
    if (size.name === "tall" || size.name === "wide") {
      const items = data.quotes.map((q) => ({
        key: q.symbol,
        name: q.name,
        value: price(q),
        ...(label ? { change: q.periodChange, changeLabel: label } : { change: q.change }),
      }));
      return size.name === "tall" ? <QuoteColumn items={items} /> : <QuoteRow items={items} />;
    }

    const chart = size.name === "large";
    const rows = (
      // medium is short: tighter rows, centred so leftover space is shared above and below.
      <ul
        className="sdk-list sdk-list-fill sdk-text-md"
        style={{ rowGap: chart ? 8 : 4, justifyContent: chart ? undefined : "center" }}
      >
        {data.quotes.map((q) => (
          <li key={q.symbol} style={{ gap: 4 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <span className="sdk-ellipsis" style={{ flex: 1 }}>
                {q.name}
              </span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                {price(q)}
                {chart && <span className="sdk-faint"> {q.currency}</span>}
              </span>
              {/* No chart in the short layout, and no room for two changes: there the period's replaces today's. */}
              <span style={{ minWidth: "4.6em", textAlign: "right" }}>
                {chart || !label ? <Change change={q.change} /> : periodChange(q)}
              </span>
            </div>
            {/* The period's prices under the row (so the name keeps its width), its change at the right. */}
            {chart && (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ flex: 1, height: 16 }}>
                  <Sparkline values={q.history} tone={toneOfChange(q.periodChange)} />
                </div>
                {label && <span className="sdk-text-xs">{periodChange(q)}</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
    );
    return (
      <div className="sdk-col">
        <div className="sdk-fill">{rows}</div>
        {chart && <FailedNote names={data.failed} />}
      </div>
    );
  },
});
