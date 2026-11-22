// Building blocks for widgets. Styling lives in src/sdk/styles.css under `.sdk-*`.
// Keep these dumb and cheap: no internal state, no timers, SVG/CSS only.

import type { CSSProperties, ReactNode } from "react";
import { isWebAddress } from "../shared/web-address";
import { formatChange } from "./format";

export type Tone = "ok" | "warn" | "crit" | "info" | "muted";

/** Steps of [from, tone], ascending. Default suits "fraction used" values (0–1). */
const USAGE_THRESHOLDS: readonly (readonly [number, Tone])[] = [
  [0, "ok"],
  [0.7, "warn"],
  [0.9, "crit"],
];

export function toneFor(value: number, steps = USAGE_THRESHOLDS): Tone {
  let tone: Tone = steps[0]?.[1] ?? "info";
  for (const [from, t] of steps) if (value >= from) tone = t;
  return tone;
}

export const toneColor = (tone: Tone) => `var(--${tone})`;

/** Up is "ok", down is "crit", none is "muted": for price changes (stocks, currencies). */
export const toneOfChange = (change: number): Tone => (change > 0 ? "ok" : change < 0 ? "crit" : "muted");

/** A change in its colour ("+1.23%"), optionally followed by a faint label for its period ("+12% 1y"). */
export function Change({ change, label }: { change: number; label?: string }) {
  return (
    <span style={{ color: toneColor(toneOfChange(change)), fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      {formatChange(change)}
      {label && <span className="sdk-faint"> {label}</span>}
    </span>
  );
}

/**
 * Big number that scales with the panel size. `fill`: the number is the whole layout (e.g. a 1×1
 * panel), so it's centred and as large as the panel allows.
 */
export function Stat(props: { value: ReactNode; unit?: string; label?: ReactNode; tone?: Tone; fill?: boolean }) {
  return (
    <div className={props.fill ? "sdk-stat sdk-stat-fill" : "sdk-stat"}>
      <span className="sdk-stat-value" style={props.tone && { color: toneColor(props.tone) }}>
        {props.value}
        {props.unit && <span className="sdk-stat-unit">{props.unit}</span>}
      </span>
      {props.label && <span className="sdk-stat-label">{props.label}</span>}
    </div>
  );
}

/** A small round mark in a status colour, before a row's text (a site that's up, a pull request that's failing). */
export function Dot({ tone }: { tone: Tone }) {
  return (
    <span style={{ flex: "none", width: "0.6em", height: "0.6em", borderRadius: "50%", background: toneColor(tone) }} />
  );
}

/** How far a row's second line is indented to start under its text, past a `Dot` and a 6 px gap. */
export const DOT_INDENT = "calc(0.6em + 6px)";

/** Area sparkline that stretches to fill its container. */
export function Sparkline(props: { values: readonly number[]; min?: number; max?: number; tone?: Tone }) {
  const { values } = props;
  const color = toneColor(props.tone ?? "info");
  if (values.length < 2) return <svg className="sdk-sparkline" />;

  const lo = props.min ?? Math.min(...values);
  const hi = props.max ?? Math.max(...values);
  const span = hi - lo || 1;
  const last = values.length - 1;
  // Keep 2 units of vertical padding so the stroke is never clipped.
  const points = values
    .map((v, i) => `${((i / last) * 100).toFixed(2)},${(98 - ((v - lo) / span) * 96).toFixed(2)}`)
    .join(" ");

  return (
    <svg className="sdk-sparkline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <polygon points={`0,100 ${points} 100,100`} fill={color} fillOpacity={0.15} />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Horizontal bar for a 0–1 fraction, with optional label and value text. */
export function Meter(props: { value: number; label?: ReactNode; text?: ReactNode; tone?: Tone }) {
  const fraction = Math.min(1, Math.max(0, props.value));
  return (
    <div className="sdk-meter">
      {(props.label || props.text) && (
        <div className="sdk-meter-head">
          <span>{props.label}</span>
          <span className="sdk-muted">{props.text}</span>
        </div>
      )}
      <div className="sdk-meter-track">
        <div
          className="sdk-meter-fill"
          style={{
            transform: `scaleX(${fraction})`,
            background: toneColor(props.tone ?? toneFor(fraction)),
          }}
        />
      </div>
    </div>
  );
}

/** Text that is also a button: looks like the surrounding text, underlines on hover. */
export function TextButton(props: { children: ReactNode; onClick: () => void; title?: string }) {
  return (
    <button type="button" className="sdk-text-button" title={props.title} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

/**
 * The name of what's shown out of several (locations, charts); with more than one it's a button that shows
 * the next. Keep `selected` with `useChoice` so each screen remembers its choice. `compact` leaves out the
 * position ("1/4") where there's no room for it.
 */
export function NextButton(props: {
  names: readonly string[];
  selected: number;
  onSelect: (index: number) => void;
  compact?: boolean;
}) {
  const { names, selected, onSelect, compact } = props;
  const name = names[selected];
  if (names.length < 2) return <span>{name}</span>;
  const next = (selected + 1) % names.length;
  return (
    <TextButton title={`Show ${names[next]}`} onClick={() => onSelect(next)}>
      {name} <span className="sdk-faint">⇄{!compact && ` ${selected + 1}/${names.length}`}</span>
    </TextButton>
  );
}

/** Label/value rows. */
export function KeyValue(props: { items: readonly (readonly [ReactNode, ReactNode])[] }) {
  return (
    <dl className="sdk-kv">
      {props.items.map(([key, value], i) => (
        <div key={i}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface ListItem {
  key: string;
  title: ReactNode;
  /** A faint line under the title, e.g. "DR · 12 min". */
  meta?: ReactNode;
  /** Opens in a new tab when the title is clicked. Only http(s) links are used. */
  href?: string;
}

/**
 * A link that opens in a new tab — only for http(s) addresses: links come from APIs and feeds, and a
 * "javascript:" one would run code in the dashboard when clicked. Anything else shows as plain text.
 */
export function WebLink(props: { href?: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const { href, className, style, children } = props;
  if (!href || !isWebAddress(href))
    return (
      <span className={className} style={style}>
        {children}
      </span>
    );
  return (
    <a className={className} style={style} href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}

/**
 * Rows of title + meta. Titles wrap to at most `lines` lines. With `fill`, the list takes its parent's
 * height and shows only the rows that fit completely — pass more items than can fit (CSS only, no measuring).
 */
export function List(props: { items: readonly ListItem[]; lines?: number; fill?: boolean }) {
  return (
    <ul
      className={props.fill ? "sdk-list sdk-list-fill" : "sdk-list"}
      style={{ "--lines": props.lines ?? 2 } as CSSProperties}
    >
      {props.items.map((item) => (
        <li key={item.key}>
          <WebLink className="sdk-list-title" href={item.href}>
            {item.title}
          </WebLink>
          {item.meta && <span className="sdk-list-meta">{item.meta}</span>}
        </li>
      ))}
    </ul>
  );
}

/** A faint line naming sources that couldn't be loaded (e.g. `data.failed` from `loadEach`); nothing if none. */
export function FailedNote({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  return <span className="sdk-faint sdk-text-xs">Couldn't load {names.join(", ")}</span>;
}
