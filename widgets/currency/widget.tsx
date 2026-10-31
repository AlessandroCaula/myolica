import {
  Change,
  defineSettings,
  defineWidget,
  FailedNote,
  NextButton,
  SIZES,
  Sparkline,
  toneOfChange,
  useStoredState,
  type InferSettings,
} from "@myolica/sdk";
import type { CurrencyData } from "./server";

/** The currencies the European Central Bank publishes rates for (via Frankfurter), the euro included. */
const CURRENCIES = [
  "AUD", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD", "HUF", "IDR", "ILS", "INR", "ISK",
  "JPY", "KRW", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "USD", "ZAR",
] as const;

/** "USD" → "USD · US Dollar", named in the browser's language. */
function currencyLabel(code: string): string {
  return `${code} · ${new Intl.DisplayNames(undefined, { type: "currency" }).of(code) ?? code}`;
}

const settings = defineSettings({
  from: {
    type: "select",
    default: "EUR",
    options: CURRENCIES,
    optionLabel: currencyLabel,
    label: "From",
    description: 'The currency to convert from. Click it on the widget to switch. Example: "EUR · Euro".',
  },
  currencies: {
    type: "list",
    item: "currency",
    placeholder: "USD",
    options: CURRENCIES,
    optionLabel: currencyLabel,
    default: "DKK; USD; GBP",
    label: "Currencies",
    description:
      'Currencies to convert to, from the ones the European Central Bank publishes. Example: "USD · US Dollar".',
  },
});

export type CurrencySettings = InferSettings<typeof settings>;

/** One currency seen from the chosen one: its rate over 30 days, oldest first (the last is today's). */
interface Row {
  code: string;
  history: number[];
  change: number;
}

/** Rates relative to `base`, from the server's rates relative to `data.base` (a cross rate is a division). */
function rowsFrom(data: CurrencyData, base: string): Row[] {
  const days = data.currencies[0]?.history.length ?? 0;
  const all = [{ code: data.base, history: Array<number>(days).fill(1) }, ...data.currencies];
  const divisor = all.find((c) => c.code === base)!.history;
  return all
    .filter((c) => c.code !== base)
    .map(({ code, history }) => {
      const cross = history.map((rate, i) => rate / divisor[i]!);
      return { code, history: cross, change: cross.at(-1)! / cross[0]! - 1 };
    });
}

/** Small amounts with 4 decimals (rates like 0.1338), bigger ones with 2 (money). */
const money = (value: number) => {
  const digits = Math.abs(value) < 10 ? 4 : 2;
  return value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

/** "250", "250.5" or "250,5"; anything else (or nothing) means 1. */
function parseAmount(text: string): number {
  const amount = Number(text.replace(",", "."));
  return text.trim() !== "" && Number.isFinite(amount) && amount > 0 ? amount : 1;
}

/** Rows that fit under the converter in the 2×1 layout. */
const MEDIUM_ROWS = 3;

const DATE = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

export default defineWidget<CurrencyData>()({
  title: "Currency",
  description: "Exchange rates over the last 30 days, with a converter.",
  source: "European Central Bank (Frankfurter)",
  // small → one rate · medium → the converter (amount, the currency to convert from: click to switch) and one
  // row per currency · large → + a 30-day chart per row
  sizes: SIZES.compact,
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    // View choices for this screen: the currency to convert from and the amount typed.
    const [selected, setSelected] = useStoredState("from", 0);
    const [amountText, setAmountText] = useStoredState("amount", "");
    const codes = [data.base, ...data.currencies.map((c) => c.code)];
    const index = selected % codes.length;
    const base = codes[index]!;
    const amount = parseAmount(amountText);
    const rows = rowsFrom(data, base);

    if (size.name === "small") {
      const row = rows[0];
      if (!row) return null;
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 2, whiteSpace: "nowrap" }}>
          <span className="sdk-muted" style={{ fontSize: 11 }}>1 {base} =</span>
          <span style={{ fontSize: "min(26cqh, 18cqw)", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
            {money(row.history.at(-1)!)}
          </span>
          <span style={{ fontSize: 12 }}>
            {row.code} <Change change={row.change} label="30d" />
          </span>
        </div>
      );
    }

    const chart = size.name === "large";
    // The short layout uses slightly bigger text and is centred, with room for its first rows only.
    const fontSize = chart ? 13 : 14;
    // The converter: an amount (empty = 1) in the chosen currency, which is clicked to switch.
    // With charts, extra room under it keeps the first chart from crowding the input.
    const converter = (
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize, flex: "none", marginBottom: chart ? 6 : 0 }}>
        <input
          type="text"
          inputMode="decimal"
          placeholder="1"
          aria-label="Amount to convert"
          value={amountText}
          onInput={(event) => setAmountText(event.currentTarget.value)}
          style={{
            width: "6em",
            padding: "1px 4px",
            border: "none",
            borderBottom: "1px solid var(--border)",
            background: "transparent",
            color: "var(--text)",
            font: "inherit",
            fontVariantNumeric: "tabular-nums",
            textAlign: "right",
          }}
        />
        <NextButton names={codes} selected={index} onSelect={setSelected} />
        <span className="sdk-faint" style={{ marginLeft: "auto", fontSize: 11 }}>30 days</span>
      </div>
    );
    const list = (
      <ul className={chart ? "sdk-list sdk-list-fill" : "sdk-list"} style={{ fontSize, rowGap: chart ? 10 : 3 }}>
        {(chart ? rows : rows.slice(0, MEDIUM_ROWS)).map((row) => (
          <li key={row.code} style={{ gap: 3 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span className="sdk-muted" style={{ flex: 1 }}>{row.code}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{money(amount * row.history.at(-1)!)}</span>
              <span style={{ minWidth: "4.6em", textAlign: "right" }}>
                <Change change={row.change} />
              </span>
            </div>
            {chart && (
              <div style={{ height: 16 }}>
                <Sparkline values={row.history} tone={toneOfChange(row.change)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    );

    // medium: the converter over the first rows, centred · large: as many rows as fit, with a chart each,
    // failures and the rates' day
    return (
      <div className="sdk-col" style={{ gap: chart ? 8 : 10, justifyContent: chart ? undefined : "center" }}>
        {converter}
        {chart ? <div className="sdk-fill">{list}</div> : list}
        {chart && (
          <>
            <FailedNote names={data.failed} />
            <span className="sdk-faint" style={{ fontSize: 11 }}>Rates of {DATE.format(new Date(`${data.date}T12:00`))}</span>
          </>
        )}
      </div>
    );
  },
});
