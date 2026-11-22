import {
  defineSettings,
  defineWidget,
  growingSize,
  type InferSettings,
  KeyValue,
  SIZES,
  type Tone,
  tip,
  toneColor,
  useElementSize,
  useNow,
} from "@myolica/sdk";
import type { ElectricityData } from "./server";
import { AUTO_ZONE, ZONE_OPTIONS, zoneLabel } from "./zones";

const settings = defineSettings({
  zone: {
    type: "select",
    default: AUTO_ZONE,
    options: ZONE_OPTIONS,
    optionLabel: zoneLabel,
    label: "Country or zone",
    description:
      "A European country (the price zone of its capital) or another of its zones; automatic follows this computer's " +
      'time zone. One zone per widget: add another widget for more. Example: "Italy · IT-North".',
  },
  currency: {
    type: "select",
    default: "local",
    options: ["local", "euro"],
    optionLabel: (value) => (value === "euro" ? "Euro" : "The zone's own currency"),
    label: "Show prices in",
    description:
      "The zone's own currency (e.g. PLN for Poland), converted at the European Central Bank's daily rate, or euro, " +
      'the currency prices are set in. Euro zones always show euro. Example: "Euro".',
  },
});

export type ElectricitySettings = InferSettings<typeof settings>;

type Hour = ElectricityData["hours"][number];

const HOUR = 3_600_000;
/** Hours of the cheapest stretch to suggest (a dishwasher or washing machine run). */
const WINDOW = 3;
/** Width one hour's bar needs; the chart shows as many upcoming hours as fit. */
const BAR_PX = 20;

// 24-hour times: "10–13" fits where "10:00 AM–01:00 PM" doesn't.
const TIME = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const HH = new Intl.DateTimeFormat(undefined, { hour: "2-digit", hourCycle: "h23" });
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "short" });
/** A price with 3 significant digits, in any unit: "12.3" cents, "0.62" PLN, "0.05" cents, "41" HUF. */
const amount = (price: number) => price.toLocaleString(undefined, { maximumSignificantDigits: 3 });
/** An hour's hover text: "15:00 · 2.1 PLN/kWh". */
const hourTip = (h: Hour, unit: string) => tip(`${TIME.format(h.time)} · ${amount(h.price)} ${unit}`);

/** The local day of a time ("2026-10-25"); a day has 23 or 25 hours when the clocks change. */
const dayOf = (time: number) => new Date(time).toLocaleDateString("sv");

/**
 * Colours each hour against its own day's prices: cheap (lowest third of that day's range), expensive (highest
 * third) or in between. Against all the hours, an expensive tomorrow would make all of today look cheap.
 */
function tonesByDay(hours: Hour[]): (hour: Hour) => Tone {
  const ranges = new Map<string, { low: number; high: number }>();
  for (const { time, price } of hours) {
    const range = ranges.get(dayOf(time));
    ranges.set(
      dayOf(time),
      range ? { low: Math.min(range.low, price), high: Math.max(range.high, price) } : { low: price, high: price },
    );
  }
  return ({ time, price }) => {
    const { low, high } = ranges.get(dayOf(time))!;
    const third = (high - low) / 3;
    return price <= low + third ? "ok" : price >= high - third ? "crit" : "warn";
  };
}

/** The `WINDOW` consecutive hours with the lowest average. */
function cheapest(hours: Hour[]) {
  let best: { from: number; average: number } | undefined;
  for (let i = 0; i + WINDOW <= hours.length; i++) {
    const average = hours.slice(i, i + WINDOW).reduce((sum, h) => sum + h.price, 0) / WINDOW;
    if (!best || average < best.average) best = { from: hours[i]!.time, average };
  }
  return best;
}

/** An hour's label: "Now", the hour, or at midnight the day it starts. `every`: label only every so many hours. */
function hourLabel(time: number, index: number, every: number) {
  const date = new Date(time);
  const midnight = date.getHours() === 0;
  const text =
    index === 0 ? "Now" : midnight ? WEEKDAY.format(date) : date.getHours() % every === 0 ? HH.format(date) : "";
  return { text, midnight };
}

/**
 * One bar per upcoming hour, as many as fit, labelled every third hour (midnight shows the day). Heights share one
 * scale (`low`–`high` of all hours), so days compare; colours come from `toneOf`.
 */
function Bars(props: { hours: Hour[]; unit: string; low: number; high: number; toneOf: (hour: Hour) => Tone }) {
  const { hours, unit, low, high, toneOf } = props;
  const [ref, box] = useElementSize<HTMLDivElement>();
  const shown = box ? hours.slice(0, Math.floor(box.width / BAR_PX)) : [];
  // Bars start at zero (or at the lowest price, when prices go negative).
  const base = Math.min(0, low);
  return (
    <div ref={ref} style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "stretch" }}>
      {shown.map((h, i) => {
        const label = hourLabel(h.time, i, 3);
        return (
          <div
            key={h.time}
            {...hourTip(h, unit)}
            style={{
              flex: "1 1 0",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
            }}
          >
            <div style={{ flex: 1, width: "70%", display: "flex", alignItems: "flex-end" }}>
              <div
                style={{
                  width: "100%",
                  height: `${Math.max(2, ((h.price - base) / (high - base || 1)) * 100)}%`,
                  borderRadius: 2,
                  background: toneColor(toneOf(h)),
                  opacity: i === 0 ? 1 : 0.75,
                }}
              />
            </div>
            <span
              className={label.midnight ? "sdk-text-xs" : "sdk-muted sdk-text-xs"}
              style={{ height: "1.3em", whiteSpace: "nowrap", fontWeight: label.midnight ? 600 : undefined }}
            >
              {label.text}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * One row per upcoming hour, as many as fit the height (only whole rows show): the time and the price in its colour.
 * The hours of the cheapest stretch (`cheap`) are tinted.
 */
function HourRows(props: { hours: Hour[]; unit: string; cheap?: { from: number }; toneOf: (hour: Hour) => Tone }) {
  const { hours, unit, cheap, toneOf } = props;
  const inCheap = (time: number) => cheap !== undefined && time >= cheap.from && time < cheap.from + WINDOW * HOUR;
  // The list takes what's left of the column's height (not all of it, as `sdk-list-fill` would).
  return (
    <ul className="sdk-list sdk-list-fill sdk-text-sm" style={{ flex: "1 1 0", height: "auto", minHeight: 0, gap: 2 }}>
      {hours.map((h, i) => {
        const label = hourLabel(h.time, i, 1);
        return (
          <li
            key={h.time}
            {...hourTip(h, unit)}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              padding: "2px 4px",
              borderRadius: 4,
              fontVariantNumeric: "tabular-nums",
              background: inCheap(h.time) ? "color-mix(in srgb, var(--ok) 18%, transparent)" : undefined,
            }}
          >
            <span
              className={label.midnight ? undefined : "sdk-muted"}
              style={{ fontWeight: label.midnight ? 600 : undefined }}
            >
              {label.text}
            </span>
            <span style={{ color: toneColor(toneOf(h)) }}>{amount(h.price)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default defineWidget<ElectricityData>()({
  title: "Electricity",
  description: "Hourly European electricity prices before taxes, cheapest hours.",
  source: "Energy-Charts (licence depends on the zone); exchange rates: ECB via Frankfurter",
  // small → the price now · medium → + the cheapest hours · tall → one row per upcoming hour, the cheapest
  // tinted · wide → the price now beside a bar per upcoming hour · large → + highest · full → + today's and
  // tomorrow's average
  sizes: { ...SIZES.compactTallWide, full: { w: 4, h: 2 } },
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    // Prices change on the hour.
    const now = useNow(HOUR).getTime();
    const upcoming = data.hours.filter((h) => h.time + HOUR > now);
    const current = upcoming[0];
    if (!current) return <div className="sdk-muted sdk-text-sm">No prices yet</div>;

    const toneOf = tonesByDay(data.hours);
    // In the narrow layouts the unit goes under the number, where both don't fit on one line.
    const narrow = size.name === "small" || size.name === "tall";
    const price = (
      <div className="sdk-col" style={{ flex: "none", height: "auto", gap: 4 }}>
        <span className="sdk-muted sdk-ellipsis sdk-text-xs">
          Now · <span {...tip(data.zone.code)}>{data.zone.name}</span>
        </span>
        <div style={{ color: toneColor(toneOf(current)), lineHeight: 1, whiteSpace: "nowrap" }}>
          <span
            style={{
              fontSize: size.name === "small" ? growingSize("lg", 34, 24) : "var(--text-2xl)",
              fontWeight: 500,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {amount(current.price)}
          </span>
          {narrow ? (
            <div className="sdk-muted sdk-text-xs" style={{ marginTop: 4 }} {...tip(data.note)}>
              {data.unit}
            </div>
          ) : (
            <span className="sdk-muted sdk-text-sm" {...tip(data.note)}>
              {" "}
              {data.unit}
            </span>
          )}
        </div>
      </div>
    );
    if (size.name === "small")
      return (
        <div className="sdk-col" style={{ justifyContent: "center" }}>
          {price}
        </div>
      );

    const best = cheapest(upcoming);
    const cheapestRow =
      best &&
      ([
        `Cheapest ${WINDOW} h`,
        `${HH.format(best.from)}–${HH.format(best.from + WINDOW * HOUR)} · ${amount(best.average)}`,
      ] as const);
    if (size.name === "medium") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 8 }}>
          {price}
          {cheapestRow && (
            <div className="sdk-text-sm">
              <KeyValue items={[cheapestRow]} />
            </div>
          )}
        </div>
      );
    }

    if (size.name === "tall") {
      return (
        <div className="sdk-col" style={{ gap: 8 }}>
          {price}
          <HourRows hours={upcoming} unit={data.unit} cheap={best} toneOf={toneOf} />
        </div>
      );
    }

    const bars = (
      <Bars
        hours={upcoming}
        unit={data.unit}
        low={Math.min(...data.hours.map((h) => h.price))}
        high={Math.max(...data.hours.map((h) => h.price))}
        toneOf={toneOf}
      />
    );
    if (size.name === "wide") {
      return (
        <div className="sdk-row" style={{ alignItems: "stretch", gap: 16, height: "100%" }}>
          <div className="sdk-col" style={{ flex: "none", justifyContent: "center", gap: 6 }}>
            {price}
            {cheapestRow && <span className="sdk-muted sdk-text-sm">{cheapestRow.join(" ")}</span>}
          </div>
          {bars}
        </div>
      );
    }

    const peak = upcoming.reduce((max, h) => (h.price > max.price ? h : max));
    const items: (readonly [string, string])[] = [
      ...(cheapestRow ? [cheapestRow] : []),
      ["Highest", `${TIME.format(peak.time)} · ${amount(peak.price)}`],
    ];
    const full = size.name === "full";
    if (full) {
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const average = (hours: Hour[]) => amount(hours.reduce((sum, h) => sum + h.price, 0) / hours.length);
      const tomorrow = data.hours.filter((h) => h.time >= midnight.getTime());
      items.push(
        ["Today", `average ${average(data.hours.filter((h) => h.time < midnight.getTime()))}`],
        // Tomorrow's prices are published around 13:00.
        ["Tomorrow", tomorrow.length > 0 ? `average ${average(tomorrow)}` : "after 13:00"],
      );
    }
    const details = (
      <div className="sdk-text-sm" style={{ flex: 1, minWidth: 0 }}>
        <KeyValue items={items} />
      </div>
    );

    return (
      <div className="sdk-col" style={{ gap: 12 }}>
        {/* Side by side only where there's room; the 2-cell-wide layout stacks them. */}
        <div
          style={{
            display: "flex",
            flexDirection: full ? "row" : "column",
            alignItems: full ? "center" : "stretch",
            gap: full ? 24 : 8,
          }}
        >
          {price}
          {details}
        </div>
        {bars}
      </div>
    );
  },
});
