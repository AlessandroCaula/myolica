import {
  defineSettings,
  defineWidget,
  FailedNote,
  formatAge,
  type InferSettings,
  SIZES,
  Stat,
  type Tone,
  tip,
  toneColor,
  useNow,
  WebLink,
} from "@myolica/sdk";
import { Icon, type IconName } from "./icons";
import {
  GROUP_NAMES,
  GROUPS,
  type Group,
  type Groups,
  type Item,
  needsFix,
  SERVICES,
  serviceOf,
  waiting,
} from "./items";
import type { PullRequestsData } from "./server";

const settings = defineSettings({
  service: {
    type: "select",
    default: "GitHub",
    options: SERVICES,
    label: "Service",
    description: "Where your pull requests are. One service per widget: add another widget for more.",
  },
  issues: {
    type: "boolean",
    default: true,
    label: "Assigned issues",
    description: "Open issues assigned to you, besides the pull requests.",
  },
  mergedDays: {
    type: "number",
    default: 7,
    min: 0,
    max: 90,
    label: "Merged in the last (days)",
    description: "Shows your recently merged pull requests, up to 90 days back.",
  },
});

export type PullRequestsSettings = InferSettings<typeof settings>;

/**
 * The tokens' names in Settings → API keys and `.env`. Not `GITHUB_TOKEN`: many shells and CI runs already set that,
 * usually with far more than read access, and Myolica would use it without the user ever entering it.
 */
export const GITHUB_KEY = "MYOLICA_GITHUB_TOKEN";
export const CODEBERG_KEY = "MYOLICA_CODEBERG_TOKEN";

/** "just now", "3 h ago". */
const ago = (ms: number) => {
  const age = formatAge(ms);
  return age === "now" ? "just now" : `${age} ago`;
};

/** An item as a row: its colour and its state in a word, for the group it's in. */
interface Row {
  item: Item;
  group: Group;
  tone: Tone;
  /** "failing", "approved", "3 h"… */
  state: string;
  /** The same in full, for the hover text. */
  says: string;
}

/**
 * An open pull request of yours: what stops it, else how far it is. Red is yours to fix, yellow still runs, green is
 * approved, grey is nothing happening.
 */
function ownState(item: Item): Pick<Row, "tone" | "state" | "says"> {
  if (item.checks === "fail") return { tone: "crit", state: "failing", says: "Checks failed" };
  if (item.conflicts) return { tone: "crit", state: "conflicts", says: "Conflicts with the base branch" };
  if (item.review === "changes") return { tone: "crit", state: "changes", says: "Changes requested" };
  if (item.draft) return { tone: "muted", state: "draft", says: "Draft" };
  if (item.checks === "pending") return { tone: "warn", state: "checking", says: "Checks running" };
  if (item.review === "approved") return { tone: "ok", state: "approved", says: "Approved" };
  // Waiting only where the repository requires a review; elsewhere nobody may have been asked.
  if (item.review === "waiting") return { tone: "muted", state: "in review", says: "Waiting for review" };
  return { tone: "muted", state: "open", says: "Open" };
}

function row(item: Item, group: Group, now: number): Row {
  switch (group) {
    case "review":
      return {
        item,
        group,
        tone: "info",
        state: "review",
        says: `Your review is requested${item.author ? ` by ${item.author}` : ""}`,
      };
    case "mine":
      return { item, group, ...ownState(item) };
    case "assigned":
      return { item, group, tone: "muted", state: formatAge(now - item.at), says: "Assigned to you" };
    case "merged":
      return { item, group, tone: "ok", state: "merged", says: `Merged ${ago(now - item.at)}` };
  }
}

interface Section {
  group: Group;
  total: number;
  rows: Row[];
}

/** Each group's rows, newest first; groups with nothing to show left out. */
function sections(groups: Groups, now: number): Section[] {
  return GROUPS.flatMap((group) => {
    const found = groups[group];
    return found?.items.length
      ? [{ group, total: found.total, rows: found.items.map((item) => row(item, group, now)) }]
      : [];
  });
}

/** All rows in one list: what waits for you first (reviews, then your pull requests to fix), then the rest. */
function byUrgency(shown: Section[]): Row[] {
  const rank = (r: Row) => (r.group === "review" ? 0 : r.group === "mine" && needsFix(r.item) ? 1 : 2);
  return shown.flatMap((section) => section.rows).sort((a, b) => rank(a) - rank(b));
}

/** What the row is; its colour says what it needs. */
function iconOf({ item, group }: Row): IconName {
  if (group === "assigned") return "issue";
  if (group === "merged") return "merged";
  return item.draft ? "draft" : "pull";
}

const repoName = (repo: string) => repo.slice(repo.indexOf("/") + 1);

/** Where it is and its state in full; when it was last updated, except a merged one ("Merged 2 d ago" says when). */
const hover = (r: Row, now: number) =>
  [`${r.item.repo} #${r.item.number}`, r.says, r.group === "merged" ? undefined : `updated ${ago(now - r.item.at)}`]
    .filter(Boolean)
    .join(" · ");

/** The row's state: muted, unless it's something to act on. */
function State({ row: r }: { row: Row }) {
  const loud = r.tone === "crit" || r.tone === "warn";
  return (
    <span
      className={loud ? "sdk-ellipsis" : "sdk-ellipsis sdk-muted"}
      style={{ flex: "none", color: loud ? toneColor(r.tone) : undefined }}
    >
      {r.state}
    </span>
  );
}

function Title({ item }: { item: Item }) {
  return (
    <WebLink
      href={item.url}
      className="sdk-ellipsis"
      style={{ flex: 1, minWidth: 0, color: "inherit", textDecoration: "none" }}
    >
      {item.title}
    </WebLink>
  );
}

/** The icon, the title (a link to it) and the state on one line. */
function Line({ row: r, now }: { row: Row; now: number }) {
  return (
    <div {...tip(hover(r, now))} style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
      <Icon name={iconOf(r)} tone={r.tone} />
      <Title item={r.item} />
      <State row={r} />
    </div>
  );
}

/**
 * The title on the first line; the repository, number, age and who opened it under it. The state only for your
 * pull requests: in the other groups it's the group's own name ("review", "merged").
 */
function TwoLines({ row: r, now }: { row: Row; now: number }) {
  const { item } = r;
  const meta = [`${repoName(item.repo)} #${item.number}`, formatAge(now - item.at), item.author]
    .filter(Boolean)
    .join(" · ");
  return (
    <div {...tip(hover(r, now))} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <Icon name={iconOf(r)} tone={r.tone} />
        <Title item={item} />
      </div>
      {/* Under the title: indented in the first line's text size, past its icon (1em) and gap. */}
      <div style={{ paddingLeft: "calc(1em + 6px)", minWidth: 0 }}>
        <div className="sdk-text-xs" style={{ display: "flex", gap: 8, minWidth: 0 }}>
          <span className="sdk-list-meta" style={{ flex: 1 }}>
            {meta}
          </span>
          {r.group === "mine" && <State row={r} />}
        </div>
      </div>
    </div>
  );
}

function Header({ group, total }: { group: Group; total: number }) {
  return (
    <div className="sdk-row sdk-text-sm sdk-muted" style={{ fontWeight: 500 }}>
      <span className="sdk-ellipsis">{GROUP_NAMES[group]}</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{total}</span>
    </div>
  );
}

/**
 * Groups one under the other, each with its name and count, as many rows as fit (the last groups give way). A group's
 * name shares its first row's place in the list, so it's never left at the bottom without a row under it.
 */
function Stacked({ shown, now }: { shown: Section[]; now: number }) {
  return (
    <ul className="sdk-list sdk-list-fill sdk-text-md">
      {shown.flatMap(({ group, total, rows }, i) =>
        rows.map((r, j) => (
          <li key={`${group}:${r.item.url}`}>
            {j === 0 && (
              <div style={{ paddingTop: i === 0 ? 0 : 4, marginBottom: 4 }}>
                <Header group={group} total={total} />
              </div>
            )}
            <TwoLines row={r} now={now} />
          </li>
        )),
      )}
    </ul>
  );
}

/** Each group in its own column, as many rows as fit in each, from the top (columns of different lengths line up). */
function Columns({ shown, now }: { shown: Section[]; now: number }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))`,
        gap: 24,
        flex: 1,
        minHeight: 0,
      }}
    >
      {shown.map(({ group, total, rows }) => (
        <div key={group} className="sdk-col" style={{ gap: 8 }}>
          <Header group={group} total={total} />
          <ul
            className="sdk-list sdk-list-fill sdk-text-md"
            style={{ flex: 1, minHeight: 0, height: "auto", justifyContent: "flex-start" }}
          >
            {rows.map((r) => (
              <li key={`${group}:${r.item.url}`}>
                <TwoLines row={r} now={now} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Message({ text, tone = "muted" }: { text: string; tone?: Tone }) {
  return (
    <div
      className="sdk-text-sm"
      style={{ display: "grid", placeItems: "center", height: "100%", textAlign: "center", color: toneColor(tone) }}
    >
      {text}
    </div>
  );
}

/** The 1×1: how many things wait for you, in the rows' colours (red: yours to fix, blue: reviews), and what they are. */
function Waiting({ groups, failed }: { groups: Groups; failed: readonly string[] }) {
  const { reviews, toFix } = waiting(groups);
  // Something that counts here is missing: there may be more, and "nothing" isn't known.
  const partial = failed.some((name) => name !== GROUP_NAMES.assigned && name !== GROUP_NAMES.merged);
  const parts = [reviews && `${reviews} review${reviews > 1 ? "s" : ""}`, toFix && `${toFix} to fix`].filter(Boolean);
  const open = groups.mine?.total ?? 0;
  const label = parts.length ? parts.join(" · ") : open ? `nothing waiting · ${open} open` : "nothing waiting";
  const count = reviews + toFix;
  if (partial) {
    const tone = toFix ? "crit" : reviews ? "info" : "muted";
    return <Stat fill value={count ? `${count}+` : "?"} tone={tone} label={parts.join(" · ") || "couldn't load all"} />;
  }
  return <Stat fill value={count} tone={toFix ? "crit" : reviews ? "info" : "ok"} label={label} />;
}

export default defineWidget<PullRequestsData>()({
  title: "Pull requests",
  description: "Your pull requests, review requests and issues.",
  source: "GitHub or Codeberg",
  keys: {
    [GITHUB_KEY]: {
      service: "GitHub",
      purpose: "A fine-grained, read-only token: Pull requests, Issues, Actions and Commit statuses.",
      signup: "https://github.com/settings/personal-access-tokens/new",
      required: true,
      onlyWith: { service: "GitHub" },
    },
    [CODEBERG_KEY]: {
      service: "Codeberg",
      purpose: "An access token with two permissions, both Read: issue and repository.",
      signup: "https://codeberg.org/user/settings/applications",
      required: true,
      onlyWith: { service: "Codeberg" },
    },
  },
  sizes: { ...SIZES.compactTall, full: { w: 4, h: 2 } },
  defaultSize: "large",
  settings,

  // small: how many things wait for you · medium: one line each, what waits for you first · tall, large: the groups
  // one under the other, two lines each · full: the groups side by side.
  Component({ data, settings, size }) {
    // Only for the ages ("3 h"): a minute is fine enough.
    const now = useNow(60_000).getTime();
    // Just switched to another service: what's here is still the old one's.
    const service = serviceOf(settings);
    if (data.service !== service) return <Message text={`Nothing from ${service} yet`} />;
    // The same words as the widget's settings.
    if (data.token === "missing") return <Message text={`Needs a ${service} key: add it in Settings → API keys`} />;
    if (data.token === "refused")
      return <Message tone="crit" text={`${service} refused your key: check it in Settings → API keys`} />;
    if (size.name === "small") return <Waiting groups={data.groups} failed={data.failed} />;

    const shown = sections(data.groups, now);
    return (
      <div className="sdk-col" style={{ gap: 4 }}>
        {shown.length === 0 ? (
          <Message text="Nothing open" />
        ) : size.name === "medium" ? (
          <ul className="sdk-list sdk-list-fill sdk-text-md">
            {byUrgency(shown).map((r) => (
              <li key={`${r.group}:${r.item.url}`}>
                <Line row={r} now={now} />
              </li>
            ))}
          </ul>
        ) : size.name === "full" ? (
          <Columns shown={shown} now={now} />
        ) : (
          <Stacked shown={shown} now={now} />
        )}
        <FailedNote names={data.failed} />
      </div>
    );
  },
});
