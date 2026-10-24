// Building blocks for widgets. Styling lives in src/web/styles.css under `.sdk-*`.
// Keep these dumb and cheap: no internal state, no timers, SVG/CSS only.

import type { CSSProperties, ReactNode } from "react";

export type Tone = "ok" | "warn" | "crit" | "info" | "muted";

/** Steps of [from, tone], ascending. Default suits "fraction used" values (0–1). */
export const USAGE_THRESHOLDS: readonly (readonly [number, Tone])[] = [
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

/** Big number that scales with the panel size. */
export function Stat(props: { value: ReactNode; unit?: string; label?: ReactNode; tone?: Tone }) {
  return (
    <div className="sdk-stat">
      <span className="sdk-stat-value" style={props.tone && { color: toneColor(props.tone) }}>
        {props.value}
        {props.unit && <span className="sdk-stat-unit">{props.unit}</span>}
      </span>
      {props.label && <span className="sdk-stat-label">{props.label}</span>}
    </div>
  );
}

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

/**
 * Lays out its children stacked (top to bottom), or side by side in equal columns when the
 * panel is wide. Pure CSS. A child with `className="sdk-fill"` takes the remaining space.
 */
export function Split(props: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="sdk-split" style={props.style}>
      {props.children}
    </div>
  );
}

/**
 * The key number(s) of a widget: a row across the top when stacked, a compact column
 * on the left when the panel is wide. Use as the first child of `<Split>`.
 */
export function Summary(props: { children: ReactNode }) {
  return <div className="sdk-summary">{props.children}</div>;
}

/** Text that is also a button: looks like the surrounding text, underlines on hover. */
export function TextButton(props: { children: ReactNode; onClick: () => void; title?: string }) {
  return (
    <button type="button" className="sdk-text-button" title={props.title} onClick={props.onClick}>
      {props.children}
    </button>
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
