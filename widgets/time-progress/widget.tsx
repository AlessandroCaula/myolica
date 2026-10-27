import { defineSettings, defineWidget, formatPercent, KeyValue, Meter, SIZES, Stat, useNow } from "@myolica/sdk";
import { readPeriods, type Progress, type WeekStart } from "./progress";

const settings = defineSettings({
  periods: {
    type: "string",
    default: "Day; Week; Month; Year",
    label: "Periods",
    description:
      'Day, Week, Month, Year, or your own span as "Name: start to end" (the end day included). ' +
      'Separate several with ";". Example: "Year; Semester: 2026-09-01 to 2026-12-18".',
  },
  weekStart: { type: "select", default: "Monday", options: ["Monday", "Sunday"] satisfies readonly WeekStart[], label: "Week starts on" },
});

const FULL = "var(--info)";
const EMPTY = "color-mix(in srgb, var(--muted) 22%, transparent)";
/**
 * Squares per row at most: a year's 52 weeks are 4 rows of 13 in the tall layout, 2 of 26 in the large one.
 */
const COLUMNS = { narrow: 13, wide: 26 };

export default defineWidget()({
  title: "Time progress",
  description: "How much of today, this week, month and year has passed.",
  sizes: SIZES.compactTall,
  defaultSize: "tall",
  settings,

  // small: name and % · medium: a bar per period · tall: squares per period, stacked · large: the same, wider, with
  // what's left. The periods are always spread evenly over the height (one alone sits in the middle).
  Component({ settings, size }) {
    // The day's "left" text counts minutes.
    const now = useNow(60_000);
    const { periods, invalid } = readPeriods(settings.periods, now, settings.weekStart);
    const note = invalid.length > 0 && (
      <span className="sdk-muted sdk-ellipsis" style={{ fontSize: 11 }}>Can't read: {invalid.join("; ")}</span>
    );
    if (periods.length === 0) {
      return note || <span className="sdk-muted" style={{ fontSize: 12 }}>Add a period in the settings, e.g. "Year".</span>;
    }
    const percent = (p: Progress) => formatPercent(p.fraction);

    let rows;
    if (size.name === "small") {
      if (periods.length === 1) return <Stat fill value={percent(periods[0]!)} label={periods[0]!.name} />;
      rows = <div style={{ fontSize: 13 }}><KeyValue items={periods.map((p) => [p.name, percent(p)] as const)} /></div>;
    } else if (size.name === "medium") {
      rows = periods.map((p) => (
        <div key={p.name} title={p.left} style={{ display: "grid", gridTemplateColumns: "4em 1fr 2.6em", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span className="sdk-ellipsis">{p.name}</span>
          <Meter value={p.fraction} tone="info" />
          <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{percent(p)}</span>
        </div>
      ));
    } else {
      // Only the large layout has room for what's left; the tall one shows it on hover.
      const large = size.name === "large";
      rows = periods.map((p) => <Block key={p.name} progress={p} columns={large ? COLUMNS.wide : COLUMNS.narrow} showLeft={large} />);
    }
    return (
      <div className="sdk-col" style={{ justifyContent: "space-evenly", gap: 8, overflow: "hidden" }}>
        {rows}
        {note}
      </div>
    );
  },
});

/** A period's name and percentage over its squares (and what's left). */
function Block(props: { progress: Progress; columns?: number; showLeft?: boolean }) {
  const { progress, columns = COLUMNS.narrow, showLeft = false } = props;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0 }} title={progress.left}>
      <div className="sdk-row" style={{ fontSize: 12, gap: 6 }}>
        <span className="sdk-ellipsis" style={{ fontWeight: 600 }}>{progress.name}</span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatPercent(progress.fraction)}</span>
      </div>
      <Squares fraction={progress.fraction} count={progress.squares} columns={columns} />
      {showLeft && <span className="sdk-muted sdk-ellipsis" style={{ fontSize: 11 }}>{progress.left}</span>}
    </div>
  );
}

/** The period as squares: passed ones full, the current one filled as far as it's gone, the rest empty. */
function Squares(props: { fraction: number; count: number; columns: number }) {
  const { fraction, count } = props;
  const columns = Math.ceil(count / Math.ceil(count / props.columns));
  const done = fraction * count;
  // Sized as if every row were full, so all periods' squares are the same size (a week takes 7/13 of the width).
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 2, width: `${(columns / props.columns) * 100}%` }}>
      {Array.from({ length: count }, (_, i) => {
        const fill = Math.min(1, Math.max(0, done - i));
        const background =
          fill >= 1 ? FULL : fill <= 0 ? EMPTY : `linear-gradient(to right, ${FULL} ${fill * 100}%, ${EMPTY} ${fill * 100}%)`;
        return <span key={i} style={{ aspectRatio: "1", borderRadius: 2, background }} />;
      })}
    </div>
  );
}
