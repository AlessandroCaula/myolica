import type { CSSProperties } from "react";
import { defineSettings, defineWidget, FailedNote, NextButton, SIZES, useStoredState, type InferSettings } from "@myolica/sdk";
import type { MusicChartsData } from "./server";

const settings = defineSettings({
  charts: {
    type: "string",
    default: "World: Worldwide; Italy",
    label: "Charts",
    description:
      'Deezer charts separated by ";", by country as Deezer names them ("Worldwide", "Italy", "UK", "USA"), each ' +
      'optionally named: "World: Worldwide". Click the chart name on the widget to switch.',
  },
});

export type MusicChartsSettings = InferSettings<typeof settings>;

type Track = MusicChartsData["charts"][number]["tracks"][number];

/** Room for two columns of rows from this many cells wide. */
const TWO_COLUMNS_FROM = 4;

function Cover({ track, size }: { track: Track; size: string | number }) {
  return (
    <img
      src={track.cover}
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
      <Cover track={track} size={34} />
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
        <a className="sdk-list-title" href={track.link} target="_blank" rel="noreferrer" style={{ "--lines": 1 } as CSSProperties}>
          {track.title}
        </a>
        <span className="sdk-list-meta">{track.artist}</span>
      </div>
    </li>
  );
}

export default defineWidget<MusicChartsData>()({
  title: "Music charts",
  description: "The most played songs, worldwide or by country, with their covers (Deezer, no key).",
  // small → the #1 · medium → the top rows · large → + the chart's name, to switch charts.
  // A bigger panel shows more rows (scale: false), in two columns from 4 cells wide.
  sizes: SIZES.compact,
  defaultSize: "large",
  scale: false,
  settings,

  Component({ data, size }) {
    const [selected, setSelected] = useStoredState("chart", 0);
    // The list may have shrunk since the choice was stored.
    const index = selected % data.charts.length;
    const { tracks } = data.charts[index]!;

    if (size.name === "small") {
      const top = tracks[0];
      if (!top) return null;
      return (
        <div className="sdk-col" style={{ alignItems: "center", justifyContent: "center", gap: 4, textAlign: "center" }}>
          <Cover track={top} size="min(52cqh, 70cqw)" />
          <span style={{ fontSize: 12, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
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
        <div className="sdk-muted" style={{ fontSize: 12 }}>
          <NextButton names={data.charts.map((c) => c.name)} selected={index} onSelect={setSelected} />
        </div>
        <div className="sdk-fill">{rows}</div>
        <FailedNote names={data.failed} />
      </div>
    );
  },
});
