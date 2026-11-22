import {
  defineSettings,
  defineWidget,
  FailedNote,
  type InferSettings,
  localDay,
  NextButton,
  SIZES,
  useChoice,
  WebLink,
} from "@myolica/sdk";
import type { CSSProperties } from "react";
import type { MusicChartsData } from "./server";

const settings = defineSettings({
  charts: {
    type: "list",
    item: "chart",
    named: true,
    placeholder: "Global",
    default: "World: Global",
    label: "Charts",
    description:
      '"Global", or a country by name or two-letter code ("Italy", "Japan", "gb"). Click the name on the widget ' +
      'to switch. Example: "Italy".',
  },
});

export type MusicChartsSettings = InferSettings<typeof settings>;

type Track = MusicChartsData["charts"][number]["tracks"][number];

/** Room for two columns of rows from this many cells wide. */
const TWO_COLUMNS_FROM = 4;

/** "331K" plays yesterday. */
const STREAMS = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const DAY = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

/** A cover, or an empty square of the same size when there is none. */
function Cover({ src, size }: { src: string | undefined; size: string | number }) {
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      style={{
        width: size,
        height: size,
        flex: "none",
        borderRadius: 4,
        objectFit: "cover",
        background: "color-mix(in srgb, var(--text) 8%, transparent)",
      }}
    />
  );
}

/** Rank · cover · title over artist. `width` is the column's share of the list. */
function Row({ track, rank, width }: { track: Track; rank: number; width: string }) {
  return (
    <li
      style={{ width, boxSizing: "border-box", paddingRight: 12, flexDirection: "row", alignItems: "center", gap: 12 }}
    >
      <span
        className="sdk-muted sdk-text-sm"
        style={{ width: "1.5em", flex: "none", textAlign: "right", fontVariantNumeric: "tabular-nums" }}
      >
        {rank}
      </span>
      <Cover src={track.cover} size={34} />
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
        <WebLink className="sdk-list-title" href={track.link} style={{ "--lines": 1 } as CSSProperties}>
          {track.title}
        </WebLink>
        <span className="sdk-list-meta">{track.artist}</span>
      </div>
      {track.streams !== undefined && (
        <span className="sdk-faint sdk-text-xs" style={{ flex: "none", fontVariantNumeric: "tabular-nums" }}>
          {STREAMS.format(track.streams)}
        </span>
      )}
    </li>
  );
}

export default defineWidget<MusicChartsData>()({
  title: "Music charts",
  description: "The most played songs, worldwide or by country.",
  source: "Spotify (through kworb.net, unofficial), or Deezer",
  // small → the #1 · medium → the top rows, with yesterday's plays · tall → the chart's name, the #1 with its
  // cover, then the next songs as text · large → + the chart's name (to switch charts), where it's from and its day.
  // A bigger panel shows more rows, in two columns from 4 cells wide.
  sizes: SIZES.compactTall,
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    const [index, setIndex] = useChoice("chart", data.charts.length);
    const chart = data.charts[index]!;
    const { tracks } = chart;

    if (size.name === "small") {
      const top = tracks[0];
      if (!top) return null;
      return (
        <div
          className="sdk-col"
          style={{ alignItems: "center", justifyContent: "center", gap: 4, textAlign: "center" }}
        >
          <Cover src={chart.topCover} size="min(52cqh, 70cqw)" />
          <span className="sdk-ellipsis sdk-text-sm" style={{ maxWidth: "100%" }}>
            {top.title}
          </span>
          <span className="sdk-list-meta" style={{ maxWidth: "100%" }}>
            {top.artist}
          </span>
        </div>
      );
    }

    const names = data.charts.map((c) => c.name);

    if (size.name === "tall") {
      const [top, ...rest] = tracks;
      if (!top) return null;
      // One column: a cover per row would leave the title a few letters, so only the #1 has one, and titles take
      // two lines rather than being cut.
      return (
        <div className="sdk-col" style={{ gap: 4 }}>
          <span className="sdk-muted sdk-text-xs">
            <NextButton names={names} selected={index} onSelect={setIndex} compact />
          </span>
          <Cover src={chart.topCover} size={48} />
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <WebLink
              className="sdk-list-title"
              href={top.link}
              style={{ "--lines": 2, fontWeight: 500 } as CSSProperties}
            >
              {top.title}
            </WebLink>
            <span className="sdk-list-meta">{top.artist}</span>
          </div>
          <div className="sdk-fill">
            <ul className="sdk-list sdk-list-fill" style={{ rowGap: 8 }}>
              {rest.map((t, i) => (
                <li key={t.id} style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                  <span
                    className="sdk-muted sdk-text-xs"
                    style={{ width: "1.3em", flex: "none", textAlign: "right", fontVariantNumeric: "tabular-nums" }}
                  >
                    {i + 2}
                  </span>
                  <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                    <WebLink
                      className="sdk-list-title sdk-text-sm"
                      href={t.link}
                      style={{ "--lines": 2 } as CSSProperties}
                    >
                      {t.title}
                    </WebLink>
                    <span className="sdk-list-meta">{t.artist}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      );
    }

    const columns = size.cells.w >= TWO_COLUMNS_FROM ? 2 : 1;
    // Two columns start at the top, so their rows line up even when the tracks run out in the second one (spread
    // out, its fewer rows would sit between the first column's).
    const justifyContent = size.name === "medium" ? "center" : columns > 1 ? "flex-start" : undefined;
    const rows = (
      <ul className="sdk-list sdk-list-fill" style={{ rowGap: 8, justifyContent }}>
        {tracks.map((t, i) => (
          <Row key={t.id} track={t} rank={i + 1} width={`${100 / columns}%`} />
        ))}
      </ul>
    );
    if (size.name === "medium") return rows;

    return (
      <div className="sdk-col" style={{ gap: 8 }}>
        <div className="sdk-text-sm" style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span className="sdk-muted">
            <NextButton names={names} selected={index} onSelect={setIndex} />
          </span>
          <span className="sdk-faint sdk-text-xs" style={{ marginLeft: "auto" }}>
            {chart.source}
            {chart.date && `, ${DAY.format(localDay(chart.date))}`}
          </span>
        </div>
        <div className="sdk-fill">{rows}</div>
        <FailedNote names={data.failed} />
      </div>
    );
  },
});
