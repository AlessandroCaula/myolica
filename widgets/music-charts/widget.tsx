import type { CSSProperties } from "react";
import { defineSettings, defineWidget, FailedNote, NextButton, SIZES, useStoredState, WebLink, type InferSettings } from "@myolica/sdk";
import type { MusicChartsData } from "./server";

const settings = defineSettings({
  charts: {
    type: "string",
    default: "World: Global; Italy",
    label: "Charts",
    description:
      '"Global", or a country by name or two-letter code ("Italy", "Denmark", "gb"). Separate several with ";", ' +
      'name one with "Name: country". Click the name on the widget to switch. Example: "World: Global; Italy".',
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
    <li style={{ width, boxSizing: "border-box", paddingRight: 12, flexDirection: "row", alignItems: "center", gap: 10 }}>
      <span className="sdk-muted" style={{ width: "1.5em", flex: "none", textAlign: "right", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
        {rank}
      </span>
      <Cover src={track.cover} size={34} />
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
        <WebLink className="sdk-list-title" href={track.link} style={{ "--lines": 1 } as CSSProperties}>
          {track.title}
        </WebLink>
        <span className="sdk-list-meta">{track.artist}</span>
      </div>
      {track.streams !== undefined && (
        <span className="sdk-faint" style={{ flex: "none", fontSize: 11, fontVariantNumeric: "tabular-nums" }}>
          {STREAMS.format(track.streams)}
        </span>
      )}
    </li>
  );
}

export default defineWidget<MusicChartsData>()({
  title: "Music charts",
  description: "The most played songs, worldwide or by country, with covers.",
  source: "Spotify (through kworb.net), or Deezer",
  // small → the #1 · medium → the top rows, with yesterday's plays · large → + the chart's name (to switch
  // charts), where it's from and its day.
  // A bigger panel shows more rows (scale: false), in two columns from 4 cells wide.
  sizes: SIZES.compact,
  defaultSize: "large",
  scale: false,
  settings,

  Component({ data, size }) {
    const [selected, setSelected] = useStoredState("chart", 0);
    // The list may have shrunk since the choice was stored.
    const index = selected % data.charts.length;
    const chart = data.charts[index]!;
    const { tracks } = chart;

    if (size.name === "small") {
      const top = tracks[0];
      if (!top) return null;
      return (
        <div className="sdk-col" style={{ alignItems: "center", justifyContent: "center", gap: 4, textAlign: "center" }}>
          <Cover src={chart.topCover} size="min(52cqh, 70cqw)" />
          <span className="sdk-ellipsis" style={{ fontSize: 12, maxWidth: "100%" }}>
            {top.title}
          </span>
          <span className="sdk-list-meta" style={{ maxWidth: "100%" }}>{top.artist}</span>
        </div>
      );
    }

    const columns = size.cells.w >= TWO_COLUMNS_FROM ? 2 : 1;
    const rows = (
      <ul
        className="sdk-list sdk-list-fill"
        style={{ rowGap: 8, justifyContent: size.name === "medium" ? "center" : undefined }}
      >
        {tracks.map((t, i) => (
          <Row key={t.id} track={t} rank={i + 1} width={`${100 / columns}%`} />
        ))}
      </ul>
    );
    if (size.name === "medium") return rows;

    return (
      <div className="sdk-col" style={{ gap: 10 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 12 }}>
          <span className="sdk-muted">
            <NextButton names={data.charts.map((c) => c.name)} selected={index} onSelect={setSelected} />
          </span>
          <span className="sdk-faint" style={{ marginLeft: "auto", fontSize: 11 }}>
            {chart.source}
            {chart.date && `, ${DAY.format(new Date(`${chart.date}T12:00`))}`}
          </span>
        </div>
        <div className="sdk-fill">{rows}</div>
        <FailedNote names={data.failed} />
      </div>
    );
  },
});
