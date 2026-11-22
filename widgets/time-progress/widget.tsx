import {
  defineSettings,
  defineWidget,
  formatPercent,
  KeyValue,
  Meter,
  SIZES,
  Stat,
  tip,
  useElementSize,
  useNow,
} from "@myolica/sdk";
import type { ReactNode } from "react";
import { type Progress, readPeriods, type WeekStart } from "./progress";

const settings = defineSettings({
  periods: {
    type: "list",
    item: "period",
    named: true,
    placeholder: "Year",
    default: "Day; Week; Month; Year",
    label: "Periods",
    description:
      'Day, Week, Month, Year, or your own span as "start to end" (the end day included) with a name. ' +
      'Example: "2026-09-01 to 2026-12-18", named "Semester".',
  },
  weekStart: {
    type: "select",
    default: "Monday",
    options: ["Monday", "Sunday"] satisfies readonly WeekStart[],
    label: "Week starts on",
    description: "The day the week's progress starts from.",
  },
});

const FULL = "var(--info)";
const EMPTY = "color-mix(in srgb, var(--muted) 22%, transparent)";
const GAP = 2;
/** Squares never grow past this (px), so a lone period in a big panel stays a row of squares, not a few tiles. */
const MAX_SQUARE = 16;
/** A period never takes more rows than this (a year: at least 13 per row), so it doesn't turn into a narrow column. */
const MAX_ROWS = 4;
/** Text heights in px (set as line heights below, so they're exact): name line, "… left" line, gaps under them. */
const NAME_LINE = 16;
const LEFT_LINE = 14;
const LINE_GAP = 5;
/** Space between periods, both ways. */
const BETWEEN = 8;
const SIDE_BY_SIDE = 24;

/** How the squares are drawn: their size (px), how many per row at most, and how many periods side by side. */
interface Fit {
  square: number;
  columns: number;
  sideBySide: number;
}

/** Each period's squares per row: balanced, so 31 days in rows of up to 26 become 16 + 15, not 26 + 5. */
const rowLength = (count: number, columns: number) => Math.ceil(count / Math.ceil(count / columns));

/**
 * The biggest squares at which every period fits the `width` × `height` box, trying every row length and one or two
 * periods side by side: a wide panel gets long rows (a month on one line) or two columns of periods, a narrow one
 * more rows. On a tie the longer rows win.
 */
function fitSquares(counts: number[], width: number, height: number, showLeft: boolean): Fit {
  const text = NAME_LINE + LINE_GAP + (showLeft ? LINE_GAP + LEFT_LINE : 0);
  let best: Fit = { square: 0, columns: 13, sideBySide: 1 };
  for (const sideBySide of counts.length > 1 ? [1, 2] : [1]) {
    const columnWidth = (width - (sideBySide - 1) * SIDE_BY_SIDE) / sideBySide;
    for (let columns = Math.ceil(Math.max(...counts) / MAX_ROWS); columns <= Math.max(...counts); columns++) {
      // Periods side by side share a line: it's as tall as the one with the most rows.
      let rows = 0;
      let lines = 0;
      for (let i = 0; i < counts.length; i += sideBySide) {
        rows += Math.max(...counts.slice(i, i + sideBySide).map((count) => Math.ceil(count / columns)));
        lines++;
      }
      const forSquares = height - lines * text - (lines - 1) * BETWEEN;
      const square = Math.min((columnWidth + GAP) / columns - GAP, (forSquares + lines * GAP) / rows - GAP, MAX_SQUARE);
      if (square >= best.square) best = { square, columns, sideBySide };
    }
  }
  return { ...best, square: Math.max(2, Math.floor(best.square)) };
}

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
    // The squares are sized to the space they get (see fitSquares).
    const [ref, box] = useElementSize<HTMLDivElement>();
    const { periods, invalid } = readPeriods(settings.periods, now, settings.weekStart);
    const note = invalid.length > 0 && (
      <span className="sdk-muted sdk-ellipsis sdk-text-xs">Can't read: {invalid.join("; ")}</span>
    );
    if (periods.length === 0) {
      return note || <span className="sdk-muted sdk-text-sm">Add a period in the settings, e.g. "Year".</span>;
    }
    const percent = (p: Progress) => formatPercent(p.fraction);

    let rows: ReactNode;
    if (size.name === "small") {
      if (periods.length === 1) return <Stat fill value={percent(periods[0]!)} label={periods[0]!.name} />;
      rows = (
        <div className="sdk-text-md">
          <KeyValue items={periods.map((p) => [p.name, percent(p)] as const)} />
        </div>
      );
    } else if (size.name === "medium") {
      rows = periods.map((p) => (
        <div
          key={p.name}
          className="sdk-text-sm"
          {...tip(p.left)}
          style={{ display: "grid", gridTemplateColumns: "4em 1fr 2.6em", alignItems: "center", gap: 8 }}
        >
          <span className="sdk-ellipsis">{p.name}</span>
          <Meter value={p.fraction} tone="info" />
          <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{percent(p)}</span>
        </div>
      ));
    } else {
      // Only the large layout has room for what's left; the tall one shows it on hover.
      const showLeft = size.name === "large";
      const noteHeight = note ? LEFT_LINE + BETWEEN : 0;
      // Before the first measurement (it comes before the first paint), small squares that fit any panel.
      const fit = box
        ? fitSquares(
            periods.map((p) => p.squares),
            box.width,
            box.height - noteHeight,
            showLeft,
          )
        : { square: 4, columns: 13, sideBySide: 1 };
      return (
        <div
          ref={ref}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${fit.sideBySide}, auto)`,
            justifyContent: "space-evenly",
            alignContent: "space-evenly",
            gap: `${BETWEEN}px ${SIDE_BY_SIDE}px`,
            height: "100%",
            overflow: "hidden",
          }}
        >
          {periods.map((p) => (
            <Block key={p.name} progress={p} fit={fit} showLeft={showLeft} />
          ))}
          {note && <div style={{ gridColumn: "1 / -1", lineHeight: `${LEFT_LINE}px` }}>{note}</div>}
        </div>
      );
    }
    return (
      <div className="sdk-spread" style={{ overflow: "hidden" }}>
        {rows}
        {note}
      </div>
    );
  },
});

/** A period's name and percentage over its squares (and what's left). */
function Block({ progress, fit, showLeft }: { progress: Progress; fit: Fit; showLeft: boolean }) {
  return (
    // As wide as the longest row of squares, so in a wide panel the percentage stays next to them.
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: LINE_GAP,
        width: fit.columns * (fit.square + GAP) - GAP,
        maxWidth: "100%",
      }}
      {...tip(progress.left)}
    >
      <div className="sdk-row sdk-text-sm" style={{ lineHeight: `${NAME_LINE}px`, gap: 6 }}>
        <span className="sdk-ellipsis" style={{ fontWeight: 600 }}>
          {progress.name}
        </span>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{formatPercent(progress.fraction)}</span>
      </div>
      <Squares fraction={progress.fraction} count={progress.squares} fit={fit} />
      {showLeft && (
        <span className="sdk-muted sdk-ellipsis sdk-text-xs" style={{ lineHeight: `${LEFT_LINE}px` }}>
          {progress.left}
        </span>
      )}
    </div>
  );
}

/** The period as squares: passed ones full, the current one filled as far as it's gone, the rest empty. */
function Squares({ fraction, count, fit }: { fraction: number; count: number; fit: Fit }) {
  const columns = rowLength(count, fit.columns);
  const done = fraction * count;
  // One grid for all periods, so their squares line up; each period wraps after its own `columns` (a week takes 7).
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${fit.columns}, ${fit.square}px)`, gap: GAP }}>
      {Array.from({ length: count }, (_, i) => {
        const fill = Math.min(1, Math.max(0, done - i));
        const background =
          fill >= 1
            ? FULL
            : fill <= 0
              ? EMPTY
              : `linear-gradient(to right, ${FULL} ${fill * 100}%, ${EMPTY} ${fill * 100}%)`;
        const place = { gridColumn: (i % columns) + 1, gridRow: Math.floor(i / columns) + 1 };
        return (
          <span
            key={i}
            style={{ ...place, height: fit.square, borderRadius: Math.min(4, fit.square / 3), background }}
          />
        );
      })}
    </div>
  );
}
