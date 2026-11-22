import {
  DOT_INDENT,
  Dot,
  defineSettings,
  defineWidget,
  FailedNote,
  formatPercent,
  type InferSettings,
  SIZES,
  Stat,
  type Tone,
  tip,
  toneColor,
  useElementSize,
} from "@myolica/sdk";
import { type CSSProperties, useRef } from "react";
import type { ServiceState } from "./check";
import { type Check, HISTORY, summary, upTimes } from "./history";
import { listedServices, listedSites } from "./listed";
import type { SiteMonitorData } from "./server";
import { SERVICE_NAMES } from "./services";

const settings = defineSettings({
  sites: {
    type: "list",
    item: "site",
    named: true,
    placeholder: "https://example.com",
    default: "Wikipedia: https://www.wikipedia.org; Google: https://www.google.com",
    label: "Sites",
    description:
      "Web addresses to check, also local ones (http://192.168.1.20:8123). The name is shown instead. " +
      'Example: "Blog: https://example.com".',
  },
  services: {
    type: "list",
    item: "service",
    options: SERVICE_NAMES,
    default: "GitHub; Cloudflare",
    label: "Services",
    description: 'Services whose own status page is read: up, degraded or down, in their words. Example: "GitHub".',
  },
  statusPages: {
    type: "list",
    item: "status page",
    named: true,
    placeholder: "status.example.com",
    default: "",
    label: "Other status pages",
    description:
      "Status pages of other services (made with Statuspage). The name is shown instead. " +
      'Example: "My host: status.myhost.com".',
  },
  problemsFirst: {
    type: "boolean",
    default: true,
    label: "Problems first",
    description: "What's down or degraded comes first; off keeps the order above.",
  },
});

export type SiteMonitorSettings = InferSettings<typeof settings>;

type Site = SiteMonitorData["sites"][number];
type Service = SiteMonitorData["services"][number];

/** A site or a service, as one row. `site` only for sites: they have a history. */
interface Row {
  key: string;
  name: string;
  tone: Tone;
  /** The response time, why it's down, or what the service says. */
  detail: string;
  /** The same in a word or two, for a narrow line: a service's state ("Degraded") instead of its words. */
  brief?: string;
  /** The same, longer: the address, since when it's down. */
  hover: string;
  site?: Site;
  /** Listed in the settings, not checked yet. */
  checking?: true;
}

const TIME = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const ms = (value: number) => (value < 1000 ? `${value} ms` : `${(value / 1000).toFixed(1)} s`);

function siteRow(name: string, site: Site): Row {
  const since = site.downSince === undefined ? "" : ` · down since ${TIME.format(site.downSince)}`;
  const detail = site.up ? ms(site.ms) : site.reason;
  return {
    key: `site:${site.address}`,
    name,
    tone: site.up ? "ok" : "crit",
    detail,
    hover: `${site.address} · ${detail}${since}`,
    site,
  };
}

const SERVICE_TONES = { up: "ok", degraded: "warn", down: "crit" } as const satisfies Record<ServiceState, Tone>;
const SERVICE_WORDS = { up: "Up", degraded: "Degraded", down: "Down" } as const satisfies Record<ServiceState, string>;

/** Down, then degraded, then the rest. */
const RANK: Partial<Record<Tone, number>> = { crit: 0, warn: 1 };

function serviceRow(name: string, s: Service): Row {
  return {
    key: `service:${s.address}`,
    name,
    tone: SERVICE_TONES[s.state],
    detail: s.state === "up" ? "Up" : s.text,
    brief: SERVICE_WORDS[s.state],
    hover: `${name}'s status page · ${s.text}`,
  };
}

/** A row added to the settings and not checked yet. */
const checkingRow = (key: string, name: string): Row => ({
  key,
  name,
  tone: "muted",
  detail: "Checking…",
  hover: "Checking…",
  checking: true,
});

/**
 * Sites, then services, as the settings list them (matched to their data by address, so a renamed one changes at
 * once), each with its last check: an added one shows at once as "Checking…", a removed one is gone at once (its
 * data stays until the next check, but no row asks for it). Services whose status page couldn't be read aren't rows:
 * they're in `failed`, by name, for `FailedNote`. With `problemsFirst`, what's wrong moves to the top (by `RANK`,
 * each group keeping that order), so a panel too small for every row hides rows that are fine, never one that's down.
 */
function rows(data: SiteMonitorData, settings: SiteMonitorSettings): { all: Row[]; failed: string[] } {
  const sites = new Map(data.sites.map((site) => [site.address, site]));
  const services = new Map(data.services.map((service) => [service.address, service]));
  const listed = listedServices(settings);
  const unread = listed.filter(({ address }) => data.failed.includes(address));
  const all: Row[] = [
    ...listedSites(settings).map(({ address, name }) => {
      const site = sites.get(address);
      return site ? siteRow(name, site) : checkingRow(`site:${address}`, name);
    }),
    ...listed
      .filter((service) => !unread.includes(service))
      .map(({ address, name }) => {
        const service = services.get(address);
        return service ? serviceRow(name, service) : checkingRow(`service:${address}`, name);
      }),
  ];
  const sorted = settings.problemsFirst ? all.sort((a, b) => (RANK[a.tone] ?? 2) - (RANK[b.tone] ?? 2)) : all;
  return { all: sorted, failed: unread.map(({ name }) => name) };
}

/** A row's detail: muted while all is well, in the row's colour when something's wrong. */
function Detail({
  row,
  text = row.detail,
  className = "",
  style,
}: {
  row: Row;
  text?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const ok = row.tone === "ok";
  return (
    <span
      className={`sdk-ellipsis ${ok ? "sdk-muted " : ""}${className}`}
      style={{ fontVariantNumeric: "tabular-nums", color: ok ? undefined : toneColor(row.tone), ...style }}
    >
      {text}
    </span>
  );
}

/**
 * The dot, the name and the detail on one line; the detail in colour when something's wrong (`brief` where the line
 * is narrow). When they don't fit, the detail gives way first (it's also in the hover text): a row must still say
 * what it is.
 */
function Line({ row, brief = false }: { row: Row; brief?: boolean }) {
  return (
    <div {...tip(row.hover)} style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
      <Dot tone={row.tone} />
      <span className="sdk-ellipsis" style={{ flex: "none", maxWidth: "70%" }}>
        {row.name}
      </span>
      <Detail row={row} text={(brief && row.brief) || row.detail} style={{ flex: 1, textAlign: "right" }} />
    </div>
  );
}

/** The dot and the name, with the detail on a second line under the name: for narrow places (tall, wide). */
function Stacked({ row }: { row: Row }) {
  return (
    <div {...tip(row.hover)} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
        <Dot tone={row.tone} />
        <span className="sdk-ellipsis">{row.name}</span>
      </div>
      {/* Under the name, past the dot. */}
      <Detail row={row} className="sdk-text-sm" style={{ paddingLeft: DOT_INDENT }} />
    </div>
  );
}

/**
 * The site's last `HISTORY` checks, oldest on the left: height = response time (against the slowest shown), red
 * and full height when it was down. Slots not filled yet show a faint baseline, so a new strip reads as filling up,
 * and every bar keeps its width and place from the first check on. It fills the box it's given.
 */
function Bars({ history }: { history: readonly Check[] }) {
  const slowest = Math.max(1, ...upTimes(history));
  const slots: (Check | undefined)[] = [...Array<undefined>(HISTORY - history.length), ...history];
  return (
    <div
      {...tip(`The last ${HISTORY} checks, oldest on the left: ${history.length} so far`)}
      style={{ width: "100%", height: "100%", display: "flex", alignItems: "flex-end" }}
    >
      {slots.map((check, i) => (
        <div
          key={i}
          style={{ flex: "1 1 0", height: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div
            style={{
              width: "60%",
              height: check === undefined ? 2 : check === null ? "100%" : `${Math.max(10, (check / slowest) * 100)}%`,
              borderRadius: 1,
              background: check === undefined ? "var(--border)" : toneColor(check === null ? "crit" : "ok"),
              opacity: typeof check === "number" ? 0.6 : 1,
            }}
          />
        </div>
      ))}
    </div>
  );
}

/** What the bars mean, in numbers: "99.2% up · avg 212 ms", or "down since 14:32" while it's down. */
function Summary({ site }: { site: Site }) {
  const { uptime, average } = summary(site.history);
  // Rounded down, so a site that was down once never reads "100%".
  const floored = Math.floor(uptime * 1000) / 1000;
  const percent = formatPercent(floored, Number.isInteger(floored * 100) ? 0 : 1);
  return (
    <span
      className="sdk-muted sdk-ellipsis sdk-text-xs"
      style={{ flex: 1, textAlign: "right", fontVariantNumeric: "tabular-nums" }}
    >
      {site.downSince !== undefined ? (
        <span style={{ color: toneColor("crit") }}>down since {TIME.format(site.downSince)}</span>
      ) : (
        `${percent} up${average !== undefined ? ` · avg ${ms(average)}` : ""}`
      )}
    </span>
  );
}

/** A row with its site's history (large, full): the bars and the summary under the line, or beside it in full. */
function SiteLine({ row, full }: { row: Row; full: boolean }) {
  if (!row.site) return <Line row={row} />;
  if (full) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 16, minWidth: 0 }}>
        <div style={{ flex: "0 0 38%", minWidth: 0 }}>
          <Line row={row} />
        </div>
        <div style={{ flex: 1, minWidth: 0, height: 18 }}>
          <Bars history={row.site.history} />
        </div>
        <div style={{ flex: "0 0 9.5em", display: "flex", minWidth: 0 }}>
          <Summary site={row.site} />
        </div>
      </div>
    );
  }
  return (
    <div className="sdk-col" style={{ height: "auto", gap: 4 }}>
      <Line row={row} />
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 16 }}>
        {/* Half the row, whatever the text beside it says. */}
        <div style={{ flex: "0 0 50%", height: "100%" }}>
          <Bars history={row.site.history} />
        </div>
        <Summary site={row.site} />
      </div>
    </div>
  );
}

/** A short list: one column in the 2×1. */
const FEW = 4;

/**
 * How a 2×1 row can be spaced, roomiest first: its padding above and below and its line height. The first that fits
 * the panel is used.
 */
const SPACINGS = [
  { padding: 4, lineHeight: 1.5 },
  { padding: 2, lineHeight: 1.5 },
  { padding: 0, lineHeight: 1.5 },
  { padding: 0, lineHeight: 1.25 },
] as const;

/**
 * The 2×1: up to `FEW` rows one per line in a single column the whole width (a service's own words fit too), spaced
 * as roomily as the panel allows; more in two columns, balanced by the browser (CSS columns), a row never split
 * between them, narrow rows saying a service's state in a word. The room is measured: the panel's height depends on
 * the screen and on its title, and rows past the bottom of one column would flow out of sight.
 */
function Columns({ rows }: { rows: Row[] }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  // The rows' text size as shown (`sdk-text-md`, times the dashboard's text size), read once the panel is measured.
  const list = useRef<HTMLUListElement>(null);
  const rowText = list.current ? parseFloat(getComputedStyle(list.current).fontSize) : 13;
  const fits = (count: number, { padding, lineHeight }: (typeof SPACINGS)[number]) =>
    !box || count * (rowText * lineHeight + 2 * padding) <= box.height;
  // The roomiest spacing that fits `count` rows one under the other (the tightest when none does).
  const spacingFor = (count: number) => SPACINGS.find((spacing) => fits(count, spacing)) ?? SPACINGS.at(-1)!;
  // Two columns for many rows, or when a short panel can't fit even a few in one.
  const twoColumns = rows.length > FEW || !fits(rows.length, SPACINGS.at(-1)!);
  const { padding, lineHeight } = spacingFor(twoColumns ? Math.ceil(rows.length / 2) : rows.length);
  return (
    <div
      ref={ref}
      style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}
    >
      <ul
        ref={list}
        className="sdk-list sdk-text-md"
        style={{
          display: "block",
          columns: twoColumns ? 2 : 1,
          columnGap: 12,
          minHeight: 0,
          overflow: "hidden",
          lineHeight,
        }}
      >
        {rows.map((row) => (
          <li key={row.key} style={{ breakInside: "avoid", paddingBlock: padding }}>
            <Line row={row} brief={twoColumns} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The narrowest an item may get in the wide layout, in px (at the layout's own size). */
const WIDE_ITEM = 96;

/**
 * The wide layout: items side by side, spread over the whole width when they fit on one line, else in two rows of
 * as many as fit, the last place saying how many more there are.
 */
function Strip({ rows }: { rows: Row[] }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const fit = box ? Math.max(1, Math.floor(box.width / WIDE_ITEM)) : 1;
  // Few enough for one line: spread over the width, wider apart. Otherwise packed, as many as fit.
  const oneLine = rows.length <= fit;
  const columns = oneLine ? Math.max(1, rows.length) : fit;
  // Nothing until measured: then one row, or two rows of `columns`.
  const places = box ? (oneLine ? fit : columns * 2) : 0;
  const hidden = rows.length > places ? rows.length - places + 1 : 0;
  const shown = rows.slice(0, hidden ? places - 1 : places);
  return (
    <div
      ref={ref}
      className="sdk-text-md"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        alignContent: "center",
        gap: oneLine ? "8px 24px" : "8px 12px",
        height: "100%",
      }}
    >
      {shown.map((row) => (
        <Stacked key={row.key} row={row} />
      ))}
      {hidden > 0 && (
        <span className="sdk-muted sdk-text-sm" style={{ alignSelf: "center" }}>
          +{hidden} more
        </span>
      )}
    </div>
  );
}

const sizes = { ...SIZES.compactTallWide, full: { w: 4, h: 2 } };

export default defineWidget<SiteMonitorData>()({
  title: "Site monitor",
  description: "Whether your sites and services are up, and how fast.",
  source: "Your sites, and the services' status pages",
  sizes,
  defaultSize: "large",
  settings,

  // small: how many are up, and what's down · medium: one line per site or service, in two columns when many ·
  // tall: one column, on two lines (name, then detail) · wide: side by side · large: + each site's last hour (bars,
  // uptime, average) · full: the same, with the bars beside each line.
  Component({ data, settings, size }) {
    const { all, failed } = rows(data, settings);

    if (size.name === "small") {
      const checked = all.filter((row) => !row.checking);
      const wrong = checked.filter((row) => row.tone !== "ok");
      const up = checked.length - wrong.length;
      const worst = wrong.some((row) => row.tone === "crit") ? "crit" : wrong.length ? "warn" : "ok";
      const label = wrong.length
        ? `${wrong[0]!.name}${wrong.length > 1 ? ` +${wrong.length - 1}` : ""}`
        : checked.length < all.length
          ? "checking…"
          : "all up";
      return <Stat fill value={`${up}/${all.length}`} tone={worst} label={label} />;
    }

    if (size.name === "wide") return <Strip rows={all} />;

    if (size.name === "medium") {
      return (
        <div className="sdk-col" style={{ gap: 4 }}>
          <Columns rows={all} />
          <FailedNote names={failed} />
        </div>
      );
    }

    const tall = size.name === "tall";
    return (
      <div className="sdk-col" style={{ gap: 4 }}>
        {/* The rows share the panel's height: room left over goes evenly between them (and a gap above and below), not in one empty block. */}
        <ul className="sdk-list sdk-list-fill sdk-text-md" style={{ rowGap: 12 }}>
          {all.map((row) => (
            <li key={row.key}>{tall ? <Stacked row={row} /> : <SiteLine row={row} full={size.name === "full"} />}</li>
          ))}
        </ul>
        <FailedNote names={failed} />
      </div>
    );
  },
});
