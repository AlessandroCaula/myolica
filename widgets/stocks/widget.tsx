import { defineSettings, defineWidget, FailedNote, SIZES, Sparkline, toneColor, type InferSettings, type Tone } from "@myolica/sdk";
import { PERIOD_NAMES, PERIODS } from "./periods";
import type { StocksData } from "./server";

const settings = defineSettings({
  period: { type: "select", default: "Today", options: PERIOD_NAMES, label: "Period" },
  symbols: {
    type: "string",
    default: "MSCI World: IWDA.AS; S&P 500: CSPX.AS; Apple: AAPL; Tesla: TSLA; Nvidia: NVDA",
    label: "Symbols",
    description:
      'Yahoo Finance symbols: stocks ("NOVO-B.CO"), funds ("IWDA.AS"), indices ("^OMXC25"), currencies ' +
      '("EURDKK=X"). Separate several with ";", name one with "Name: symbol". Example: "Apple: AAPL; Tesla: TSLA".',
  },
});

export type StocksSettings = InferSettings<typeof settings>;

type Quote = StocksData["quotes"][number];

const toneOf = (change: number): Tone => (change > 0 ? "ok" : change < 0 ? "crit" : "muted");
const price = (q: Quote) =>
  q.price.toLocaleString(undefined, { minimumFractionDigits: q.decimals, maximumFractionDigits: q.decimals });
/** "+1.23%"; big changes (long periods) without decimals: "+412%". */
function percent(change: number) {
  const digits = Math.abs(change) >= 1 ? 0 : 2;
  const value = (change * 100).toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${change > 0 ? "+" : ""}${value}%`;
}

/** A change in its colour, optionally followed by a faint period label ("+12% 1y"). */
function Change({ change, label }: { change: number; label?: string }) {
  return (
    <span style={{ color: toneColor(toneOf(change)), fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      {percent(change)}
      {label && <span className="sdk-faint"> {label}</span>}
    </span>
  );
}

export default defineWidget<StocksData>()({
  title: "Stocks",
  description: "Prices and changes of stocks, funds and currencies, today or over time.",
  source: "Yahoo Finance",
  sizes: SIZES.compact,
  defaultSize: "large",
  settings,

  // small: the first symbol · medium: one row per symbol, as many as fit · large: + the period's chart per row.
  // With a period other than Today, its change is shown too (in medium instead of today's, for lack of room).
  Component({ data, size }) {
    const label = PERIODS[data.period].short;
    const periodChange = (q: Quote) => label && <Change change={q.periodChange} label={label} />;
    if (size.name === "small") {
      const q = data.quotes[0]!;
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 2, whiteSpace: "nowrap" }}>
          <span className="sdk-muted sdk-ellipsis" style={{ fontSize: 11 }}>{q.name}</span>
          <span style={{ fontSize: "min(30cqh, 20cqw)", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{price(q)}</span>
          <Change change={q.change} />
          {periodChange(q)}
        </div>
      );
    }
    const chart = size.name === "large";
    const rows = (
      // medium is short: tighter rows, centred so leftover space is shared above and below.
      <ul
        className="sdk-list sdk-list-fill"
        style={{ fontSize: 13, rowGap: chart ? 10 : 4, justifyContent: chart ? undefined : "center" }}
      >
        {data.quotes.map((q) => (
          <li key={q.symbol} style={{ gap: 3 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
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
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ flex: 1, height: 16 }}>
                  <Sparkline values={q.history} tone={toneOf(q.periodChange)} />
                </div>
                {label && <span style={{ fontSize: 11 }}>{periodChange(q)}</span>}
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
