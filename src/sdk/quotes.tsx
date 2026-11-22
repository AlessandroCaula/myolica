// Prices with their change down one column or across one row: the tall and wide layouts of widgets that list
// several (stocks, currencies). The column shows as many whole items as fit; the row fits them all. CSS only.

import { Change } from "./components";

export interface QuoteItem {
  key: string;
  /** What it is: "Apple", "USD". */
  name: string;
  /** The price or rate, formatted. */
  value: string;
  /** The change as a fraction, shown in its colour. */
  change: number;
  /** A faint label for the change's period ("30d"); none for today's. */
  changeLabel?: string;
}

/** One item per row (the name, then the value and its change), as many as fit the height. */
export function QuoteColumn({ items }: { items: readonly QuoteItem[] }) {
  return (
    <ul className="sdk-list sdk-list-fill" style={{ gap: 6 }}>
      {items.map((item) => (
        <li key={item.key} style={{ gap: 2 }}>
          <span className="sdk-muted sdk-ellipsis sdk-text-xs">{item.name}</span>
          {/* The change moves under the value when both don't fit on one line. */}
          <span
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "baseline",
              columnGap: 6,
            }}
          >
            <span className="sdk-text-base" style={{ fontVariantNumeric: "tabular-nums" }}>
              {item.value}
            </span>
            <span className="sdk-text-xs">
              <Change change={item.change} label={item.changeLabel} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Items on two lines from this many, so each stays readable. */
const TWO_LINES_FROM = 6;

/**
 * The width one item needs, in em of its value's font: the longest of its three lines (a digit is about 0.6em;
 * the name and change are at 0.6em), plus the room between items. Names longer than 12 characters are cut.
 */
function widthOf(item: QuoteItem): number {
  const change = 7 + (item.changeLabel ? item.changeLabel.length + 1 : 0);
  return Math.max(item.value.length * 0.6, Math.min(item.name.length, 12) * 0.36, change * 0.36) + 1;
}

/** The name and change: smaller than the value, but never too small to read. */
const SECONDARY = { fontSize: "max(var(--text-xs), 0.6em)", lineHeight: 1.2 } as const;

/**
 * All the items side by side (name, value, change stacked), sized so every one fits: one item is a big number,
 * more share the width with smaller text, and from 6 they take two lines. Sized with CSS from its own box (it's a
 * size container), so it fits whatever else shares the panel.
 */
export function QuoteRow({ items }: { items: readonly QuoteItem[] }) {
  if (items.length === 0) return null;
  const lines = items.length >= TWO_LINES_FROM ? 2 : 1;
  const perLine = Math.ceil(items.length / lines);
  const em = perLine * Math.max(...items.map(widthOf));
  // As wide as the items allow and as tall as the lines allow (an item is about 3 of its em tall), never above the
  // type scale's largest size. Not growingSize: the items must all fit, so there's no floor.
  const fontSize = `min(var(--text-2xl), ${(100 / em).toFixed(2)}cqw, ${(100 / (lines * 3)).toFixed(2)}cqh)`;
  return (
    <div style={{ containerType: "size", height: "100%" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${perLine}, minmax(0, 1fr))`,
          alignContent: "space-evenly",
          height: "100%",
          fontSize,
        }}
      >
        {items.map((item) => (
          <div key={item.key} style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0 }}>
            <span className="sdk-muted sdk-ellipsis" style={{ ...SECONDARY, maxWidth: "100%" }}>
              {item.name}
            </span>
            <span style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>{item.value}</span>
            <span style={SECONDARY}>
              <Change change={item.change} label={item.changeLabel} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
