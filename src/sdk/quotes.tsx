// Prices with their change in one column or one row: the tall and wide layouts of widgets that list several
// (stocks, currencies). Both show as many whole items as fit, with CSS only (no measuring).

import type { ReactNode } from "react";
import { Change } from "./components";

export interface QuoteItem {
  key: string;
  /** What it is: "Apple", "USD". */
  name: ReactNode;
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
        <li key={item.key} style={{ gap: 1 }}>
          <span className="sdk-muted sdk-ellipsis" style={{ fontSize: 11 }}>
            {item.name}
          </span>
          {/* The change moves under the value when both don't fit on one line. */}
          <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: 6 }}>
            <span style={{ fontSize: 14, fontVariantNumeric: "tabular-nums" }}>{item.value}</span>
            <span style={{ fontSize: 11 }}>
              <Change change={item.change} label={item.changeLabel} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The items side by side (name, value, change stacked), as many as fit the width. Each item is as tall as the
 * row, so the ones that don't fit wrap to a second line below it, which is clipped.
 */
export function QuoteTicker({ items }: { items: readonly QuoteItem[] }) {
  return (
    <div
      style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-around", columnGap: 16, height: "100%", overflow: "hidden" }}
    >
      {items.map((item) => (
        <div
          key={item.key}
          style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, whiteSpace: "nowrap" }}
        >
          <span className="sdk-muted" style={{ fontSize: 11 }}>
            {item.name}
          </span>
          <span style={{ fontSize: 16, fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{item.value}</span>
          <span style={{ fontSize: 11 }}>
            <Change change={item.change} label={item.changeLabel} />
          </span>
        </div>
      ))}
    </div>
  );
}
