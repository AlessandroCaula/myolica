import {
  defineSettings,
  defineWidget,
  localDay,
  NextButton,
  SIZES,
  useChoice,
  useElementSize,
  type InferSettings,
} from "@myolica/sdk";
import { describe, hh, mm, rainSummary, WET_DAY_MM, WET_MM, weekday, type Day, type Hour } from "./forecast";
import type { WeatherData } from "./server";

const settings = defineSettings({
  units: { type: "select", default: "celsius", options: ["celsius", "fahrenheit"], label: "Units" },
  locations: {
    type: "list",
    item: "place",
    named: true,
    placeholder: "Copenhagen",
    default: "Copenhagen",
    label: "Locations",
    description:
      'Places, with the country when the name is ambiguous; the name, if given, is shown instead of the place. ' +
      'Click the name on the widget to switch. Example: "Rome, IT".',
  },
});

export type WeatherSettings = InferSettings<typeof settings>;

/** Width one hour needs. The strip measures itself and shows as many hours as fit in one row. */
const HOUR_COLUMN_PX = 46;

/**
 * small → icon + temperature · medium → + description and rain summary · large → + location, high/low, wind and
 * hours · forecast → the details beside the current weather, + the next days · detailed → + sunrise/sunset ·
 * full → + chance of rain and wind per hour, bigger days.
 */
const sizes = {
  ...SIZES.compact,
  forecast: { w: 3, h: 2 },
  detailed: { w: 4, h: 2 },
  full: { w: 4, h: 3 },
};

/** The layouts with hours: spread over the panel's height, the bottom row kept a little off its edge. */
const SPREAD = { justifyContent: "space-between", paddingBottom: 6 } as const;

/** One row of hours, as many as fit the width. `extended` adds each hour's chance of rain and wind. */
function HourlyStrip({ hours, dayNames, extended }: { hours: Hour[]; dayNames: string[]; extended: boolean }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const shown = box ? hours.slice(0, Math.max(3, Math.floor(box.width / HOUR_COLUMN_PX))) : [];
  // The mm line only takes space when some shown hour has rain.
  const anyRain = shown.some((h) => h.rain >= WET_MM);
  let midnights = 0;

  return (
    <div ref={ref} style={{ display: "flex", flex: "none" }}>
      {shown.map((h, i) => {
        // Midnight shows the day it starts.
        const midnight = i > 0 && h.hour === 0;
        if (midnight) midnights++;
        const label = i === 0 ? "Now" : midnight ? (dayNames[midnights - 1] ?? "00") : hh(h.hour);
        return <HourColumn key={i} hour={h} label={label} strong={midnight} showRain={anyRain} extended={extended} />;
      })}
    </div>
  );
}

/** One hour: time, icon, temperature, the rain in mm when it rains (+ chance and wind when extended). */
function HourColumn(props: { hour: Hour; label: string; strong: boolean; showRain: boolean; extended: boolean }) {
  const { hour: h, label, strong, showRain, extended } = props;
  const { text, icon } = describe(h.code, h.isDay);
  const small = { fontSize: 11, fontVariantNumeric: "tabular-nums" } as const;
  return (
    <div
      title={`${text} · ${h.chance}% chance of rain · wind ${h.wind} m/s`}
      style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}
    >
      <span className={strong ? undefined : "sdk-muted"} style={{ fontSize: 11, fontWeight: strong ? 600 : undefined }}>
        {label}
      </span>
      <span style={{ fontSize: 16, lineHeight: 1.2 }}>{icon}</span>
      <span style={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{h.temperature}°</span>
      {showRain && (
        <span style={{ ...small, color: "var(--info)", minHeight: "1.3em" }}>{h.rain >= WET_MM ? mm(h.rain) : ""}</span>
      )}
      {extended && (
        <>
          <span className="sdk-faint" style={small}>
            {h.chance}%
          </span>
          <span className="sdk-faint" style={small}>
            {h.wind} m/s
          </span>
        </>
      )}
    </div>
  );
}

/** The next days: one compact line, or (`big`) a column per day. */
function DayRow({ days, big }: { days: Day[]; big: boolean }) {
  if (!big) {
    return (
      <div className="sdk-row" style={{ flex: "none", fontSize: 12, justifyContent: "space-between", whiteSpace: "nowrap" }}>
        {days.map((day) => {
          const d = describe(day.code);
          return (
            <span key={day.date} title={d.text}>
              <span className="sdk-muted">{weekday.format(localDay(day.date))}</span> {d.icon} {day.max}°
              <span className="sdk-faint">/{day.min}°</span>
              {day.rain >= WET_DAY_MM && <span style={{ color: "var(--info)" }}> {mm(day.rain)} mm</span>}
            </span>
          );
        })}
      </div>
    );
  }
  return (
    <div className="sdk-row" style={{ flex: "none", fontSize: 12, alignItems: "center", gap: 12 }}>
      {days.map((day) => {
        const d = describe(day.code);
        return (
          <div key={day.date} style={{ textAlign: "center", flex: 1, minWidth: 52 }} title={d.text}>
            <div className="sdk-muted">{weekday.format(localDay(day.date))}</div>
            <div style={{ fontSize: 18, margin: "2px 0" }}>{d.icon}</div>
            <div>
              {day.max}° <span className="sdk-faint">{day.min}°</span>
            </div>
            <div style={{ color: "var(--info)", minHeight: "1.4em" }}>{day.rain >= WET_DAY_MM ? `${mm(day.rain)} mm` : ""}</div>
          </div>
        );
      })}
    </div>
  );
}

export default defineWidget<WeatherData>()({
  title: "Weather",
  description: "Weather now, by the hour and for the next days.",
  source: "Open-Meteo",
  sizes,
  defaultSize: "detailed",
  settings,

  Component({ data, size }) {
    const [index, setIndex] = useChoice("location", data.locations.length);
    const place = data.locations[index]!;
    const now = describe(place.code, place.isDay);

    if (size.name === "small") {
      return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: "100%" }}>
          <span style={{ fontSize: "min(45cqh, 26cqw)", lineHeight: 1 }}>{now.icon}</span>
          <span style={{ fontSize: "min(45cqh, 26cqw)", fontWeight: 500, lineHeight: 1 }}>{place.temperature}°</span>
        </div>
      );
    }

    // In the one-row medium layout the icon and temperature take a larger share of the height.
    const compact = size.name === "medium";
    const current = (
      <div style={{ display: "flex", alignItems: "center", gap: 12, flex: "none" }}>
        <span style={{ fontSize: compact ? "min(48cqh, 16cqw)" : "clamp(28px, 20cqh, 64px)", lineHeight: 1 }}>
          {now.icon}
        </span>
        <div>
          <div style={{ fontSize: compact ? "min(40cqh, 14cqw)" : "clamp(24px, 17cqh, 56px)", fontWeight: 500, lineHeight: 1 }}>
            {place.temperature}°
          </div>
          <div className="sdk-muted" style={{ fontSize: 12, marginTop: 4, whiteSpace: "nowrap" }}>
            {now.text} · feels {place.feelsLike}°
          </div>
        </div>
      </div>
    );

    const rain = rainSummary(place.hourly);
    const rainLine = (
      <div className="sdk-ellipsis" title={rain.text} style={{ fontSize: 12, color: rain.wet ? "var(--info)" : "var(--muted)" }}>
        {rain.wet ? "🌧 " : ""}
        {rain.text}
      </div>
    );
    if (compact) {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 6 }}>
          {current}
          {rainLine}
        </div>
      );
    }

    const location = <NextButton names={data.locations.map((l) => l.name)} selected={index} onSelect={setIndex} />;
    const [today, ...nextDays] = place.daily;
    const dayNames = nextDays.map((day) => weekday.format(localDay(day.date)));
    const hours = <HourlyStrip hours={place.hourly} dayNames={dayNames} extended={size.name === "full"} />;
    const highLow = today && `High ${today.max}° · Low ${today.min}°`;
    const wind = `Wind ${place.wind} m/s ${place.windFrom}`;

    if (size.name === "large") {
      return (
        <div className="sdk-col" style={SPREAD}>
          {current}
          <div className="sdk-muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
            <div>{location}</div>
            <div className="sdk-ellipsis">{highLow ? `${highLow} · ${wind}` : wind}</div>
            {rainLine}
          </div>
          {hours}
        </div>
      );
    }

    // forecast, detailed and full: current conditions with the details beside them, the hours, the next days.
    const narrow = size.name === "forecast";
    return (
      <div className="sdk-col" style={{ ...SPREAD, gap: 10 }}>
        <div className="sdk-row" style={{ alignItems: "center" }}>
          {current}
          <div className="sdk-muted" style={{ fontSize: 12, lineHeight: 1.6, textAlign: "right", minWidth: 0 }}>
            <div>{location}</div>
            {/* Narrower: high/low and wind on their own lines, and no sunrise/sunset. */}
            {narrow ? (
              <>
                {highLow && <div>{highLow}</div>}
                <div>{wind}</div>
              </>
            ) : (
              <div>{highLow ? `${highLow} · ${wind}` : wind}</div>
            )}
            {!narrow && place.sun.rise && place.sun.set && (
              <div>
                Sunrise {place.sun.rise} · Sunset {place.sun.set}
              </div>
            )}
            {rainLine}
          </div>
        </div>
        {hours}
        <DayRow days={nextDays} big={size.name === "full"} />
      </div>
    );
  },
});
