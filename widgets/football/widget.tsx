import {
  defineSettings,
  defineWidget,
  growingSize,
  type InferSettings,
  SIZES,
  type Tone,
  toneColor,
  useElementSize,
} from "@myolica/sdk";
import type { CSSProperties, ReactNode } from "react";
import type { FootballData } from "./server";

const settings = defineSettings({
  team: {
    type: "string",
    default: "",
    label: "Team",
    description:
      "A club in the top league of Italy, England, Spain, Germany, France, the Netherlands, Portugal or Brazil, or in " +
      'MLS. One team per widget: add another widget for more. Example: "Inter".',
  },
});

export type FootballSettings = InferSettings<typeof settings>;

type Match = FootballData["results"][number];
type Standing = FootballData["table"][number];

/** small → next match (or the live score) · medium → last result + next match · tall → next match, form, the
 * league table around the team · wide → last result, next match, position, form, later matches, one per column
 * · large → recent results + next matches · full → + the league table. */
const sizes = { ...SIZES.compactTallWide, full: { w: 4, h: 2 } };

const DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
/** "Sun 25": short enough to leave room for the opponent. */
const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric" });
const TIME = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const versus = (m: Match) => `${m.home ? "vs" : "at"} ${m.opponent}`;
/** "3–1", from the team's side. */
const score = (m: Match) => m.goals?.join("–");

function outcome(m: Match): { letter: string; tone: Tone } {
  const [own, other] = m.goals ?? [0, 0];
  return own > other
    ? { letter: "W", tone: "ok" }
    : own < other
      ? { letter: "L", tone: "crit" }
      : { letter: "D", tone: "warn" };
}

/** The last results as coloured letters, oldest first (the latest at the right). */
function Form({ results, className, style }: { results: Match[]; className?: string; style?: CSSProperties }) {
  return (
    <span className={className} style={{ display: "flex", fontWeight: 600, ...style }}>
      {results.map((m) => {
        const { letter, tone } = outcome(m);
        return (
          <span key={m.time} style={{ color: toneColor(tone) }}>
            {letter}
          </span>
        );
      })}
    </span>
  );
}

/** W/D/L in its colour, then the score from the team's side ("3–1"). */
function Result({ match }: { match: Match }) {
  const { letter, tone } = outcome(match);
  return (
    <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      <span style={{ display: "inline-block", width: "1.4em", fontWeight: 600, color: toneColor(tone) }}>{letter}</span>
      {score(match)}
    </span>
  );
}

/** One row: what · who · when, the last part faint. */
function Row(props: { lead: ReactNode; opponent: string; when: string }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "baseline", whiteSpace: "nowrap" }}>
      <span style={{ flex: "none", minWidth: "4.2em" }}>{props.lead}</span>
      <span className="sdk-ellipsis" style={{ flex: 1 }}>
        {props.opponent}
      </span>
      <span className="sdk-muted sdk-text-xs">{props.when}</span>
    </div>
  );
}

/** Table rows in px (set as line height and gap below, so the count that fits is exact). */
const TABLE_LINE = 18;
const TABLE_GAP = 4;

/** `count` rows with the team in the middle (or as close as the top/bottom of the table allows). */
function around(table: Standing[], count: number): Standing[] {
  const at = table.findIndex((row) => row.own);
  if (at === -1) return [];
  const from = Math.max(0, Math.min(at - Math.floor(count / 2), table.length - count));
  return table.slice(from, from + count);
}

/**
 * The league table around the team: as many rows as fit the height (more in a taller panel). `narrow` (one
 * column) leaves out the matches played.
 */
function Table({ table, narrow }: { table: Standing[]; narrow?: boolean }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const count = box ? Math.floor((box.height + TABLE_GAP) / (TABLE_LINE + TABLE_GAP)) : 0;
  return (
    <div
      ref={ref}
      className="sdk-fill"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: TABLE_GAP,
        lineHeight: `${TABLE_LINE}px`,
        overflow: "hidden",
      }}
    >
      {around(table, count).map((row) => (
        <div
          key={row.position}
          style={{
            display: "flex",
            gap: 12,
            margin: "0 -6px",
            padding: "0 6px",
            borderRadius: 4,
            // The team's own row stands out without a status colour (red would read as "lost").
            ...(row.own && { fontWeight: 600, background: "color-mix(in srgb, var(--text) 8%, transparent)" }),
          }}
        >
          <span className="sdk-muted" style={{ width: "1.6em", textAlign: "right" }}>
            {row.position}
          </span>
          <span className="sdk-ellipsis" style={{ flex: 1 }}>
            {row.team}
          </span>
          {!narrow && <span className="sdk-muted sdk-text-xs">{row.played}</span>}
          <span style={{ minWidth: "1.4em", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
            {row.points}
          </span>
        </div>
      ))}
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <span className="sdk-faint sdk-ellipsis sdk-text-xs" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
    {children}
  </span>
);

const ORDINAL = new Intl.PluralRules("en", { type: "ordinal" });
const SUFFIX: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
/** 3 → "3rd". */
const ordinal = (n: number) => `${n}${SUFFIX[ORDINAL.select(n)] ?? "th"}`;

/** What a column of the wide layout shows: a label, a big value and a line under it. */
interface BlockProps {
  label: ReactNode;
  value: ReactNode;
  detail: ReactNode;
}

/** A column of the wide layout; all but the first have a line on their left. */
function Block({ label, value, detail, first }: BlockProps & { first: boolean }) {
  return (
    <div
      style={{
        flex: "1 1 0",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 2,
        margin: "6px 0",
        padding: first ? "0 12px 0 0" : "0 12px",
        borderLeft: first ? undefined : "1px solid var(--border)",
      }}
    >
      <Heading>{label}</Heading>
      <span
        className="sdk-text-xl"
        style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
      >
        {value}
      </span>
      <span className="sdk-muted sdk-ellipsis sdk-text-sm">{detail}</span>
    </div>
  );
}

/** A coming match: its day, the kick-off time, the opponent (and the competition, if `withCompetition`). */
const fixtureBlock = (m: Match, withCompetition = false): BlockProps => ({
  label: DAY.format(m.time),
  value: TIME.format(m.time),
  detail: withCompetition ? `${versus(m)} · ${m.competition}` : versus(m),
});

const LIVE = { color: toneColor("crit"), fontWeight: 600 } as const;

export default defineWidget<FootballData>()({
  title: "Football",
  description: "Your team's results, next matches and league table.",
  source: "football-data.org, or ESPN (unofficial)",
  keys: {
    FOOTBALL_DATA_KEY: {
      service: "football-data.org",
      purpose: "Official results, fixtures and tables. Without it the widget uses ESPN.",
      signup: "https://www.football-data.org/client/register",
    },
  },
  sizes,
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    const next = data.fixtures[0];
    // Results are oldest first; the latest is the last one.
    const last = data.results.at(-1);

    if (size.name === "small") {
      const match = data.live ?? next;
      if (!match) return <div className="sdk-muted sdk-text-sm">No matches scheduled</div>;
      return (
        <div
          className="sdk-col"
          style={{ justifyContent: "center", alignItems: "center", gap: 4, textAlign: "center" }}
        >
          <span className="sdk-muted sdk-text-xs">{data.live ? "Live" : DAY.format(match.time)}</span>
          <span style={{ fontSize: growingSize("lg", 20, 14), fontWeight: 500 }}>
            {data.live ? score(match) : TIME.format(match.time)}
          </span>
          <span className="sdk-text-sm">{versus(match)}</span>
        </div>
      );
    }

    if (size.name === "tall") {
      const match = data.live ?? next;
      return (
        <div className="sdk-col sdk-text-sm" style={{ gap: 8 }}>
          {match ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 2, whiteSpace: "nowrap" }}>
              {data.live ? (
                <span className="sdk-text-xs" style={LIVE}>
                  Live
                </span>
              ) : (
                <span className="sdk-muted sdk-text-xs">{DAY.format(match.time)}</span>
              )}
              <span className="sdk-text-xl" style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
                {data.live ? score(match) : TIME.format(match.time)}
              </span>
              <span className="sdk-ellipsis sdk-text-sm">{versus(match)}</span>
              <span className="sdk-faint sdk-ellipsis sdk-text-xs">{match.competition}</span>
            </div>
          ) : (
            <span className="sdk-muted sdk-text-sm">No matches scheduled</span>
          )}
          <Form results={data.results} className="sdk-text-md" style={{ justifyContent: "space-between" }} />
          <Table table={data.table} narrow />
        </div>
      );
    }

    if (size.name === "wide") {
      const own = data.table.find((row) => row.own);
      const leader = data.table[0]!;
      // In order of interest; a wider panel shows more of them, one per column.
      const blocks: (BlockProps | false | undefined)[] = [
        data.live
          ? { label: <span style={LIVE}>Live</span>, value: score(data.live), detail: versus(data.live) }
          : last && { label: "Last", value: <Result match={last} />, detail: versus(last) },
        next && fixtureBlock(next),
        own && {
          label: "Table",
          value: ordinal(own.position),
          detail: own === leader ? `${own.points} pts` : `${own.points} pts · top ${leader.points}`,
        },
        data.results.length > 0 && {
          label: "Form",
          value: <Form results={data.results} style={{ letterSpacing: "0.08em" }} />,
          detail: `last ${data.results.length}`,
        },
        ...data.fixtures.slice(1).map((m) => fixtureBlock(m, true)),
      ];
      return (
        <div style={{ display: "flex", height: "100%" }}>
          {blocks
            .filter((block): block is BlockProps => !!block)
            .slice(0, size.cells.w)
            .map((block, i) => (
              <Block key={i} {...block} first={i === 0} />
            ))}
        </div>
      );
    }

    const results = (count: number) =>
      data.results
        .slice(-count)
        .map((m) => <Row key={m.time} lead={<Result match={m} />} opponent={versus(m)} when={DAY.format(m.time)} />);
    // The competition only fits in the full layout.
    const full = size.name === "full";
    const fixtures = (count?: number) =>
      data.fixtures
        .slice(0, count)
        .map((m) => (
          <Row
            key={m.time}
            lead={SHORT_DAY.format(m.time)}
            opponent={versus(m)}
            when={full ? `${TIME.format(m.time)} · ${m.competition}` : TIME.format(m.time)}
          />
        ));
    const liveRow = data.live && (
      <Row
        lead={<span style={LIVE}>LIVE {score(data.live)}</span>}
        opponent={versus(data.live)}
        when={data.live.competition}
      />
    );

    if (size.name === "medium") {
      return (
        <div className="sdk-col sdk-text-md" style={{ justifyContent: "center" }}>
          {liveRow ?? (last && results(1))}
          {fixtures(1)}
        </div>
      );
    }

    // Each heading shares its first row's place, so it's never left apart from its rows (or alone at the bottom).
    const group = (heading: string, rows: ReactNode[]) =>
      rows.map((row, i) => (
        <li key={`${heading}${i}`}>
          {i === 0 && <Heading>{heading}</Heading>}
          {row}
        </li>
      ));
    // The last results, then as many coming matches as fit; rows spread over the rest.
    const matches = (
      <ul className="sdk-list sdk-list-fill sdk-text-md" style={{ rowGap: 6 }}>
        {liveRow && <li>{liveRow}</li>}
        {group("Results", results(data.live ? 4 : 5))}
        {group("Next", fixtures())}
      </ul>
    );
    if (size.name === "large") return matches;

    return (
      <div style={{ display: "flex", gap: 24, height: "100%" }}>
        <div style={{ flex: 1, minWidth: 0 }}>{matches}</div>
        <div className="sdk-col sdk-text-md" style={{ flex: "0 0 38%", gap: 6 }}>
          <Heading>Table</Heading>
          <Table table={data.table} />
        </div>
      </div>
    );
  },
});
