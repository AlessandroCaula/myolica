import {
  Change,
  defineSettings,
  defineWidget,
  FailedNote,
  growingSize,
  type InferSettings,
  localDay,
  NextButton,
  QuoteColumn,
  QuoteRow,
  SIZES,
  Sparkline,
  toneOfChange,
  useChoice,
  useStoredState,
} from "@myolica/sdk";
import type { CurrencyData } from "./server";

/** The currencies the European Central Bank publishes rates for (via Frankfurter), the euro included. */
const CURRENCIES = [
  "AUD",
  "BRL",
  "CAD",
  "CHF",
  "CNY",
  "CZK",
  "DKK",
  "EUR",
  "GBP",
  "HKD",
  "HUF",
  "IDR",
  "ILS",
  "INR",
  "ISK",
  "JPY",
  "KRW",
  "MXN",
  "MYR",
  "NOK",
  "NZD",
  "PHP",
  "PLN",
  "RON",
  "SEK",
  "SGD",
  "THB",
  "TRY",
  "USD",
  "ZAR",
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
    default: "USD; GBP; JPY",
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

/**
 * Small amounts with 4 decimals (rates like 0.1338), bigger ones with 2 (money), and none from 1000 up, so
 * converted amounts still fit one column.
 */
const money = (value: number) => {
  const size = Math.abs(value);
  const digits = size < 10 ? 4 : size < 1000 ? 2 : 0;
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

/** The amount to convert (empty = 1), typed in every layout and shared by all of them. */
function AmountInput({ value, onChange, width }: { value: string; onChange: (text: string) => void; width?: string }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      placeholder="1"
      aria-label="Amount to convert"
      value={value}
      onInput={(event) => onChange(event.currentTarget.value)}
      style={{
        // Without a width: all the width the line leaves free, with less padding (in one column every pixel
        // counts: it's a digit more).
        ...(width ? { width, padding: "2px 4px" } : { flex: 1, width: 0, padding: 2 }),
        border: "none",
        borderBottom: "1px solid var(--border)",
        background: "transparent",
        color: "var(--text)",
        font: "inherit",
        fontVariantNumeric: "tabular-nums",
        textAlign: "right",
      }}
    />
  );
}

export default defineWidget<CurrencyData>()({
  title: "Currency",
  description: "Exchange rates over the last 30 days, with a converter.",
  source: "European Central Bank (Frankfurter)",
  // Every layout starts with the converter: an amount and the currency to convert from (click to switch).
  // small → the first currency · medium → one row per currency (also in a 3×1) · tall → one currency per row,
  // as many as fit · wide (from 4×1) → all of them side by side, sized to fit · large → + a 30-day chart per row
  sizes: SIZES.compactTallRow,
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    // View choices for this screen: the currency to convert from and the amount typed.
    const codes = [data.base, ...data.currencies.map((c) => c.code)];
    const [index, setIndex] = useChoice("from", codes.length);
    const [amountText, setAmountText] = useStoredState("amount", "");
    const base = codes[index]!;
    const amount = parseAmount(amountText);
    const rows = rowsFrom(data, base);
    const converted = (row: Row) => money(amount * row.history.at(-1)!);
    // The amount and the currency to convert from, the same size in every layout. One column (small, tall) has
    // no room for the switch's position; only the side-by-side wide layout leads to its results with "=".
    const narrow = size.name === "small" || size.name === "tall";
    const from = (
      <div
        className="sdk-text-base"
        style={{ display: "flex", alignItems: "baseline", gap: narrow ? 4 : 6, flex: "none", whiteSpace: "nowrap" }}
      >
        <AmountInput value={amountText} onChange={setAmountText} width={narrow ? undefined : "6em"} />
        <NextButton names={codes} selected={index} onSelect={setIndex} compact={narrow} />
        {size.name === "wide" && "="}
      </div>
    );

    if (size.name === "small") {
      const row = rows[0];
      if (!row) return null;
      const value = converted(row);
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 2, whiteSpace: "nowrap" }}>
          {/* Some room under the amount, so it reads as the question and the number as the answer. */}
          <div style={{ marginBottom: 12 }}>{from}</div>
          {/* Shrinks for long amounts so the number fits the width (a digit is about 0.6em wide): floor `sm`, not
              `lg`, so even a 12-digit amount fits with Large text. */}
          <span
            style={{
              fontSize: growingSize("sm", 26, Math.min(18, 140 / value.length)),
              fontWeight: 500,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {value}
          </span>
          <span className="sdk-text-sm">
            {row.code} <Change change={row.change} />
          </span>
        </div>
      );
    }

    if (size.name === "tall" || size.name === "wide") {
      const items = rows.map((row) => ({
        key: row.code,
        name: row.code,
        value: converted(row),
        change: row.change,
        changeLabel: "30d",
      }));
      return size.name === "tall" ? (
        <div className="sdk-col">
          {from}
          <div className="sdk-fill">
            <QuoteColumn items={items} />
          </div>
        </div>
      ) : (
        <div className="sdk-row" style={{ alignItems: "stretch", height: "100%", gap: 16 }}>
          <div style={{ alignSelf: "center" }}>{from}</div>
          <div className="sdk-fill">
            <QuoteRow items={items} />
          </div>
        </div>
      );
    }

    const chart = size.name === "large";
    // With charts, extra room under the converter keeps the first chart from crowding the input.
    const converter = (
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flex: "none", marginBottom: chart ? 6 : 0 }}>
        {from}
        <span className="sdk-faint sdk-text-xs" style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>
          30 days
        </span>
      </div>
    );
    const list = (
      // The short layout's rows use slightly bigger text and are centred, with room for the first ones only.
      <ul
        className={chart ? "sdk-list sdk-list-fill sdk-text-md" : "sdk-list sdk-text-base"}
        style={{ rowGap: chart ? 8 : 4 }}
      >
        {(chart ? rows : rows.slice(0, MEDIUM_ROWS)).map((row) => (
          <li key={row.code} style={{ gap: 4 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <span className="sdk-muted" style={{ flex: 1 }}>
                {row.code}
              </span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{converted(row)}</span>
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
      <div className="sdk-col" style={{ gap: 8, justifyContent: chart ? undefined : "center" }}>
        {converter}
        {chart ? <div className="sdk-fill">{list}</div> : list}
        {chart && (
          <>
            <FailedNote names={data.failed} />
            <span className="sdk-faint sdk-text-xs">Rates of {DATE.format(localDay(data.date))}</span>
          </>
        )}
      </div>
    );
  },
});
