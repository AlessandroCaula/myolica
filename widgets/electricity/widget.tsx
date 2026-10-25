import {
  defineSettings,
  defineWidget,
  KeyValue,
  SIZES,
  toneColor,
  useElementSize,
  useNow,
  type InferSettings,
  type Tone,
} from "@myolica/sdk";
import type { ElectricityData } from "./server";

const settings = defineSettings({
  zone: {
    type: "string",
    default: "Denmark",
    label: "Country or zone",
    description:
      'A European country ("Denmark", "Italy", "Germany") or one of its price zones: Denmark has DK1 (west) and ' +
      'DK2 (east, the default), Italy IT-North, IT-Centre-North, IT-Centre-South (the default), IT-South, ' +
      "IT-Sicily, IT-Sardinia; Sweden SE1–SE4; Norway NO1–NO5. One zone per widget.",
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
/** Euro cents/kWh, with decimals only where they matter (spot prices are sometimes a fraction of a cent). */
const cents = (price: number) =>
  price.toLocaleString(undefined, { maximumFractionDigits: Math.abs(price) < 1 ? 2 : Math.abs(price) < 10 ? 1 : 0 });

/** Cheap (lowest third of the range), expensive (highest third) or in between. */
function toneOf(price: number, low: number, high: number): Tone {
  const third = (high - low) / 3;
  return price <= low + third ? "ok" : price >= high - third ? "crit" : "warn";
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

/** One bar per upcoming hour, as many as fit, labelled every third hour (midnight shows the day). */
function Bars({ hours, low, high }: { hours: Hour[]; low: number; high: number }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const shown = box ? hours.slice(0, Math.floor(box.width / BAR_PX)) : [];
  // Bars start at zero (or at the lowest price, when prices go negative).
  const base = Math.min(0, low);
  return (
    <div ref={ref} style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "stretch" }}>
      {shown.map((h, i) => {
        const date = new Date(h.time);
        const midnight = date.getHours() === 0;
        const label = i === 0 ? "Now" : midnight ? WEEKDAY.format(date) : date.getHours() % 3 === 0 ? HH.format(date) : "";
        return (
          <div
            key={h.time}
            title={`${TIME.format(date)} · ${cents(h.price)} cent/kWh`}
            style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}
          >
            <div style={{ flex: 1, width: "70%", display: "flex", alignItems: "flex-end" }}>
              <div
                style={{
                  width: "100%",
                  height: `${Math.max(2, ((h.price - base) / (high - base || 1)) * 100)}%`,
                  borderRadius: 2,
                  background: toneColor(toneOf(h.price, low, high)),
                  opacity: i === 0 ? 1 : 0.75,
                }}
              />
            </div>
            <span
              className={midnight ? undefined : "sdk-muted"}
              style={{ fontSize: 10, height: "1.3em", whiteSpace: "nowrap", fontWeight: midnight ? 600 : undefined }}
            >
              {label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default defineWidget<ElectricityData>()({
  title: "Electricity",
  description:
    "The hourly electricity spot price in a European country for today and tomorrow, and the cheapest hours " +
    "(Energy-Charts, no key; data CC BY 4.0 Bundesnetzagentur | SMARD.de). Excludes tariffs, taxes and VAT.",
  // small → the price now · medium → + the cheapest hours · large → + highest and a bar per upcoming hour ·
  // wide → + today's and tomorrow's average
  sizes: { ...SIZES.compact, wide: { w: 4, h: 2 } },
  defaultSize: "large",
  settings,

  Component({ data, size }) {
    // Prices change on the hour.
    const now = useNow(HOUR).getTime();
    const upcoming = data.hours.filter((h) => h.time + HOUR > now);
    const current = upcoming[0];
    if (!current) return <div className="sdk-muted" style={{ fontSize: 12 }}>No prices yet</div>;

    const prices = data.hours.map((h) => h.price);
    const low = Math.min(...prices);
    const high = Math.max(...prices);
    const price = (
      <div className="sdk-col" style={{ flex: "none", height: "auto", gap: 4 }}>
        <span className="sdk-muted" style={{ fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          Now · <span title={data.zone.code}>{data.zone.name}</span>
        </span>
        <div style={{ color: toneColor(toneOf(current.price, low, high)), lineHeight: 1, whiteSpace: "nowrap" }}>
          <span
            style={{ fontSize: size.name === "small" ? "min(34cqh, 24cqw)" : 34, fontWeight: 500, fontVariantNumeric: "tabular-nums" }}
          >
            {cents(current.price)}
          </span>
          {/* Under the number in the 1×1 layout, where both don't fit on one line. */}
          {size.name === "small" ? <div className="sdk-muted" style={{ fontSize: 11, marginTop: 4 }}>cent/kWh</div> : (
            <span className="sdk-muted" style={{ fontSize: 12 }}> cent/kWh</span>
          )}
        </div>
      </div>
    );
    if (size.name === "small") return <div className="sdk-col" style={{ justifyContent: "center" }}>{price}</div>;

    const best = cheapest(upcoming);
    const cheapestRow =
      best &&
      ([`Cheapest ${WINDOW} h`, `${HH.format(best.from)}–${HH.format(best.from + WINDOW * HOUR)} · ${cents(best.average)}`] as const);
    if (size.name === "medium") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 8 }}>
          {price}
          {cheapestRow && <div style={{ fontSize: 12 }}><KeyValue items={[cheapestRow]} /></div>}
        </div>
      );
    }

    const peak = upcoming.reduce((max, h) => (h.price > max.price ? h : max));
    const items: (readonly [string, string])[] = [
      ...(cheapestRow ? [cheapestRow] : []),
      ["Highest", `${TIME.format(peak.time)} · ${cents(peak.price)}`],
    ];
    const wide = size.name === "wide";
    if (wide) {
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const average = (hours: Hour[]) => cents(hours.reduce((sum, h) => sum + h.price, 0) / hours.length);
      const tomorrow = data.hours.filter((h) => h.time >= midnight.getTime());
      items.push(
        ["Today", `average ${average(data.hours.filter((h) => h.time < midnight.getTime()))}`],
        // Tomorrow's prices are published around 13:00.
        ["Tomorrow", tomorrow.length > 0 ? `average ${average(tomorrow)}` : "after 13:00"],
      );
    }
    const details = <div style={{ fontSize: 12, flex: 1, minWidth: 0 }}><KeyValue items={items} /></div>;

    return (
      <div className="sdk-col" style={{ gap: 12 }}>
        {/* Side by side only where there's room; the 2-cell-wide layout stacks them. */}
        <div
          style={{ display: "flex", flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: wide ? 24 : 10 }}
        >
          {price}
          {details}
        </div>
        <Bars hours={upcoming} low={low} high={high} />
      </div>
    );
  },
});
