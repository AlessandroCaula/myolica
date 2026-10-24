import { defineSettings, defineWidget, FailedNote, SIZES, Sparkline, toneColor, type InferSettings, type Tone } from "@myolica/sdk";
import type { StocksData } from "./server";

const settings = defineSettings({
  symbols: {
    type: "string",
    default: "MSCI World: IWDA.AS; S&P 500: CSPX.AS; Apple: AAPL; Tesla: TSLA; Nvidia: NVDA",
    label: "Symbols",
    description:
      'Yahoo Finance symbols separated by ";", each optionally named: "Apple: AAPL". Stocks ("NOVO-B.CO" in ' +
      'Copenhagen), ETFs ("IWDA.AS" in Amsterdam), indices ("^OMXC25"), currencies ("EURDKK=X").',
  },
});

export type StocksSettings = InferSettings<typeof settings>;

type Quote = StocksData["quotes"][number];

const toneOf = (change: number): Tone => (change > 0 ? "ok" : change < 0 ? "crit" : "muted");
const price = (q: Quote) =>
  q.price.toLocaleString(undefined, { minimumFractionDigits: q.decimals, maximumFractionDigits: q.decimals });
const percent = (change: number) =>
  `${change > 0 ? "+" : ""}${(change * 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

function Change({ change }: { change: number }) {
  return <span style={{ color: toneColor(toneOf(change)), fontVariantNumeric: "tabular-nums" }}>{percent(change)}</span>;
}

export default defineWidget<StocksData>()({
  title: "Stocks",
  description: "Prices and today's change for stocks, indices and currencies (Yahoo Finance, no key).",
  sizes: SIZES.compact,
  defaultSize: "large",
  settings,

  // small: the first symbol · medium: one row per symbol, as many as fit · large: + today's chart per row
  Component({ data, size }) {
    if (size.name === "small") {
      const q = data.quotes[0]!;
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 2, whiteSpace: "nowrap" }}>
          <span className="sdk-muted" style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis" }}>{q.name}</span>
          <span style={{ fontSize: "min(30cqh, 20cqw)", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{price(q)}</span>
          <Change change={q.change} />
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
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {q.name}
              </span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                {price(q)}
                {chart && <span className="sdk-faint"> {q.currency}</span>}
              </span>
              <span style={{ width: "4.6em", textAlign: "right" }}>
                <Change change={q.change} />
              </span>
            </div>
            {/* Today's prices, under the row so the name keeps its width. */}
            {chart && (
              <div style={{ height: 16 }}>
                <Sparkline values={q.today} tone={toneOf(q.change)} />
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
