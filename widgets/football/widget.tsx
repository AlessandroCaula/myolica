import type { ReactNode } from "react";
import { defineSettings, defineWidget, SIZES, toneColor, type InferSettings, type Tone } from "@myolica/sdk";
import type { FootballData } from "./server";

const settings = defineSettings({
  team: {
    type: "string",
    default: "Inter",
    label: "Team",
    description: 'A club in a top European league, e.g. "Inter", "Liverpool", "Real Madrid". One team per widget.',
  },
});

export type FootballSettings = InferSettings<typeof settings>;

type Match = FootballData["results"][number];

/** small → next match (or the live score) · medium → last result + next match · large → recent results + next
 * matches · table → + the league table around the team. */
const sizes = { ...SIZES.compact, table: { w: 4, h: 2 } };

const DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
/** "Sun 25": short enough to leave room for the opponent. */
const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const versus = (m: Match) => `${m.home ? "vs" : "at"} ${m.opponent}`;

function outcome(m: Match): { letter: string; tone: Tone } {
  const [own, other] = m.goals ?? [0, 0];
  return own > other ? { letter: "W", tone: "ok" } : own < other ? { letter: "L", tone: "crit" } : { letter: "D", tone: "warn" };
}

/** W/D/L in its colour, then the score from the team's side ("3–1"). */
function Result({ match }: { match: Match }) {
  const { letter, tone } = outcome(match);
  return (
    <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      <span style={{ display: "inline-block", width: "1.4em", fontWeight: 600, color: toneColor(tone) }}>{letter}</span>
      {match.goals?.join("–")}
    </span>
  );
}

/** One row: what · who · when, the last part faint. */
function Row(props: { lead: ReactNode; opponent: string; when: string }) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "baseline", whiteSpace: "nowrap" }}>
      <span style={{ flex: "none", minWidth: "4.2em" }}>{props.lead}</span>
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{props.opponent}</span>
      <span className="sdk-muted" style={{ fontSize: 11 }}>{props.when}</span>
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <span className="sdk-faint" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em" }}>{children}</span>
);

export default defineWidget<FootballData>()({
  title: "Football",
  description: "Your team's recent results, next matches and league position (football-data.org, or ESPN as a fallback).",
  sizes,
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    const next = data.fixtures[0];
    // Results are oldest first; the latest is the last one.
    const last = data.results.at(-1);

    if (size.name === "small") {
      const match = data.live ?? next;
      if (!match) return <div className="sdk-muted" style={{ fontSize: 12 }}>No matches scheduled</div>;
      return (
        <div className="sdk-col" style={{ justifyContent: "center", alignItems: "center", gap: 4, textAlign: "center" }}>
          <span className="sdk-muted" style={{ fontSize: 11 }}>{data.live ? "Live" : DAY.format(match.time)}</span>
          <span style={{ fontSize: "min(20cqh, 14cqw)", fontWeight: 500 }}>
            {data.live ? match.goals?.join("–") : TIME.format(match.time)}
          </span>
          <span style={{ fontSize: 12 }}>{versus(match)}</span>
        </div>
      );
    }

    const results = (count: number) =>
      data.results.slice(-count).map((m) => <Row key={m.time} lead={<Result match={m} />} opponent={versus(m)} when={DAY.format(m.time)} />);
    // The competition only fits in the wide layout.
    const wide = size.name === "table";
    const fixtures = (count: number) =>
      data.fixtures.slice(0, count).map((m) => (
        <Row
          key={m.time}
          lead={SHORT_DAY.format(m.time)}
          opponent={versus(m)}
          when={wide ? `${TIME.format(m.time)} · ${m.competition}` : TIME.format(m.time)}
        />
      ));
    const liveRow = data.live && (
      <Row lead={<span style={{ color: toneColor("crit"), fontWeight: 600 }}>LIVE {data.live.goals?.join("–")}</span>} opponent={versus(data.live)} when={data.live.competition} />
    );

    if (size.name === "medium") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", fontSize: 13 }}>
          {liveRow ?? (last && results(1))}
          {fixtures(1)}
        </div>
      );
    }

    const matches = (
      <div className="sdk-col" style={{ fontSize: 13, gap: 6 }}>
        {liveRow}
        <Heading>Results</Heading>
        {results(data.live ? 4 : 5)}
        <Heading>Next</Heading>
        {fixtures(3)}
      </div>
    );
    if (size.name === "large") return matches;

    return (
      <div style={{ display: "flex", gap: 24, height: "100%" }}>
        <div style={{ flex: 1, minWidth: 0 }}>{matches}</div>
        <div className="sdk-col" style={{ flex: "0 0 38%", fontSize: 13, gap: 6 }}>
          <Heading>Table</Heading>
          {data.table.map((row) => (
            <div
              key={row.position}
              style={{
                display: "flex",
                gap: 10,
                margin: "0 -6px",
                padding: "0 6px",
                borderRadius: 4,
                // The team's own row stands out without a status colour (red would read as "lost").
                ...(row.own && { fontWeight: 600, background: "color-mix(in srgb, var(--text) 8%, transparent)" }),
              }}
            >
              <span className="sdk-muted" style={{ width: "1.6em", textAlign: "right" }}>{row.position}</span>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.team}</span>
              <span className="sdk-muted" style={{ fontSize: 11 }}>{row.played}</span>
              <span style={{ width: "2em", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{row.points}</span>
            </div>
          ))}
          <span className="sdk-faint" style={{ marginTop: "auto", fontSize: 11 }}>Data: {data.source}</span>
        </div>
      </div>
    );
  },
});
