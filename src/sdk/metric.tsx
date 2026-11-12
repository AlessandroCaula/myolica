// The standard "metric with history" view for the SIZES.compact layouts. CPU and memory use it, and
// future metrics (network, disk, GPU, …) can too: each widget only supplies its numbers.

import type { ReactNode } from "react";
import { Sparkline, Stat, type Tone } from "./components";
import type { PanelSize, SIZES } from "./size";

/**
 * small → the number · medium → number + chart · large → number + details + extra + chart.
 */
export function MetricView(props: {
  size: PanelSize<keyof typeof SIZES.compact>;
  /** The main number, formatted, e.g. "42%". */
  value: string;
  /** Its unit, drawn smaller after it (e.g. "KB/s"): keeps a long value on one line. */
  unit?: string;
  tone: Tone;
  /** History for the chart, as fractions 0–1 (oldest first). */
  history: readonly number[];
  /** Under the number from medium up, e.g. "11.2 GB of 16 GB". */
  label?: ReactNode;
  /** Large: a line of context under the number, e.g. the load average. */
  details?: ReactNode;
  /** Large: anything between the number and the chart, e.g. per-core bars. */
  extra?: ReactNode;
}) {
  const { size, value, unit, tone } = props;
  if (size.name === "small") return <Stat fill value={value} unit={unit} tone={tone} />;

  const number = <Stat value={value} unit={unit} tone={tone} label={props.label} />;
  const chart = (
    <div className="sdk-fill" style={{ alignSelf: "stretch" }}>
      <Sparkline values={props.history} min={0} max={1} tone={tone} />
    </div>
  );

  if (size.name === "medium") {
    return (
      <div className="sdk-row" style={{ alignItems: "center", gap: 16, height: "100%" }}>
        {number}
        {chart}
      </div>
    );
  }
  return (
    <div className="sdk-col">
      {number}
      {props.details && (
        <span className="sdk-muted sdk-text-sm">
          {props.details}
        </span>
      )}
      {props.extra}
      {chart}
    </div>
  );
}
