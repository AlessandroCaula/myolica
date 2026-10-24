import {
  atLeast,
  defineSettings,
  defineWidget,
  Split,
  TextButton,
  useElementSize,
  useStoredState,
  type InferSettings,
} from "@myolica/sdk";
import type { WeatherData } from "./server";

const settings = defineSettings({
  locations: {
    type: "string",
    default: "Copenhagen",
    label: "Locations",
    description: 'One or more places separated by ";", e.g. "Copenhagen; Kongens Lyngby; Rome, IT". Click the name on the widget to switch.',
  },
  units: { type: "select", default: "celsius", options: ["celsius", "fahrenheit"], label: "Units" },
});

export type WeatherSettings = InferSettings<typeof settings>;

/** WMO weather codes → [description, day icon, night icon]. */
const CODES: Record<number, [string, string, string?]> = {
  0: ["Clear", "☀️", "🌙"],
  1: ["Mostly clear", "🌤️", "🌙"],
  2: ["Partly cloudy", "⛅", "☁️"],
  3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"],
  48: ["Rime fog", "🌫️"],
  51: ["Light drizzle", "🌦️", "🌧️"],
  53: ["Drizzle", "🌦️", "🌧️"],
  55: ["Heavy drizzle", "🌧️"],
  56: ["Freezing drizzle", "🌧️"],
  57: ["Freezing drizzle", "🌧️"],
  61: ["Light rain", "🌦️", "🌧️"],
  63: ["Rain", "🌧️"],
  65: ["Heavy rain", "🌧️"],
  66: ["Freezing rain", "🌧️"],
  67: ["Freezing rain", "🌧️"],
  71: ["Light snow", "🌨️"],
  73: ["Snow", "🌨️"],
  75: ["Heavy snow", "❄️"],
  77: ["Snow grains", "🌨️"],
  80: ["Showers", "🌦️", "🌧️"],
  81: ["Showers", "🌧️"],
  82: ["Heavy showers", "⛈️"],
  85: ["Snow showers", "🌨️"],
  86: ["Snow showers", "🌨️"],
  95: ["Thunderstorm", "⛈️"],
  96: ["Thunderstorm, hail", "⛈️"],
  99: ["Thunderstorm, hail", "⛈️"],
};

function describe(code: number, isDay = true): { text: string; icon: string } {
  const [text, day, night] = CODES[code] ?? ["Unknown", "❔"];
  return { text, icon: isDay ? day : (night ?? day) };
}

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });

type Forecast = WeatherData["locations"][number];
type Hour = Forecast["hourly"][number];
type Day = Forecast["daily"][number];

/** Less than this many mm in an hour counts as dry. */
const WET_MM = 0.1;
/** Width one hour needs. The strip measures itself and shows as many hours as fit in one row. */
const HOUR_COLUMN_PX = 46;
/** Panel heights (px) from which the next days get their bigger layout, and hours show chance of rain, then wind. */
const BIG_DAYS_FROM_PX = 300;
const HOUR_CHANCE_FROM_PX = 300;
const HOUR_WIND_FROM_PX = 340;

const hh = (hour: number) => String(hour).padStart(2, "0");
const mm = (amount: number) => (amount >= 10 ? Math.round(amount).toString() : amount.toFixed(1));

/** Wet stretches of hours. A single dry hour inside a shower doesn't split it. */
function rainSpells(hours: Hour[]): { start: number; end: number; total: number }[] {
  const spells: { start: number; end: number; total: number }[] = [];
  hours.forEach((h, i) => {
    if (h.rain < WET_MM) return;
    const last = spells.at(-1);
    if (last && i - last.end <= 2) {
      last.end = i;
      last.total += h.rain;
    } else {
      spells.push({ start: i, end: i, total: h.rain });
    }
  });
  return spells;
}

/** "Rain now · 1.2 mm · again from 14:00", "Rain from 23:00 · 6.2 mm" or "No rain next 24 h". */
function rainSummary(hours: Hour[]): { text: string; wet: boolean } {
  const [first, second] = rainSpells(hours);
  if (!first) return { text: `No rain next ${hours.length} h`, wet: false };
  const from = (i: number) => `${hh(hours[i]!.hour)}:00`;
  if (first.start > 0) return { text: `Rain from ${from(first.start)} · ${mm(first.total)} mm`, wet: true };
  const again = second ? ` · again from ${from(second.start)}` : "";
  return { text: `Rain now · ${mm(first.total)} mm${again}`, wet: true };
}

interface HourDetails {
  chance: boolean;
  wind: boolean;
}

/** One row of hours: as many as fit the width. */
function HourlyStrip({ hours, dayNames, details }: { hours: Hour[]; dayNames: string[]; details: HourDetails }) {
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
        return <HourColumn key={i} hour={h} label={label} strong={midnight} showRain={anyRain} details={details} />;
      })}
    </div>
  );
}

/** One hour: time, icon, temperature, and the rain in mm when it rains. */
function HourColumn(props: { hour: Hour; label: string; strong: boolean; showRain: boolean; details: HourDetails }) {
  const { hour: h, label, strong, showRain, details } = props;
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
      {details.chance && (
        <span className="sdk-faint" style={small}>
          {h.chance}%
        </span>
      )}
      {details.wind && (
        <span className="sdk-faint" style={small}>
          {h.wind} m/s
        </span>
      )}
    </div>
  );
}

/** The next days: one compact line, or a column per day when there's height for it. */
function DayRow({ days, big }: { days: Day[]; big: boolean }) {
  if (!big) {
    return (
      <div className="sdk-row" style={{ flex: "none", fontSize: 12, justifyContent: "space-between", whiteSpace: "nowrap" }}>
        {days.map((day) => {
          const d = describe(day.code);
          return (
            <span key={day.date} title={d.text}>
              <span className="sdk-muted">{weekday.format(new Date(`${day.date}T12:00`))}</span> {d.icon} {day.max}°
              <span className="sdk-faint">/{day.min}°</span>
              {day.rain >= 0.5 && <span style={{ color: "var(--info)" }}> {mm(day.rain)} mm</span>}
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
            <div className="sdk-muted">{weekday.format(new Date(`${day.date}T12:00`))}</div>
            <div style={{ fontSize: 18, margin: "2px 0" }}>{d.icon}</div>
            <div>
              {day.max}° <span className="sdk-faint">{day.min}°</span>
            </div>
            <div style={{ color: "var(--info)", minHeight: "1.4em" }}>{day.rain >= 0.5 ? `${mm(day.rain)} mm` : ""}</div>
          </div>
        );
      })}
    </div>
  );
}

export default defineWidget<WeatherData, typeof settings>({
  title: "Weather",
  description: "Current conditions and forecast from Open-Meteo (no API key needed).",
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 2, h: 1 },
  settings,

  Component({ data, size }) {
    // Which of the configured locations is shown; remembered in this browser.
    const [selected, setSelected] = useStoredState("location", 0);
    const count = data.locations.length;
    const place = data.locations[selected % count]!;
    const now = describe(place.code, place.isDay);
    const [today, ...nextDays] = place.daily;
    const wide = size.shape === "wide";
    const rain = rainSummary(place.hourly);

    // Tiny: icon and temperature only.
    if (size.tier === "xs") {
      return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: "100%" }}>
          <span style={{ fontSize: "min(55cqh, 20cqw)", lineHeight: 1 }}>{now.icon}</span>
          <span style={{ fontSize: "min(55cqh, 20cqw)", fontWeight: 500, lineHeight: 1 }}>{place.temperature}°</span>
        </div>
      );
    }

    // Stacked: the next days fit from medium size up (one line, or columns when tall).
    // Wide: the hours get the space first; the days only join on long strips.
    const showDays = atLeast(size.tier, "m") && (!wide || size.width >= 900);
    const bigDays = wide || size.height >= BIG_DAYS_FROM_PX;
    const hourDetails = {
      chance: !wide && size.height >= HOUR_CHANCE_FROM_PX,
      wind: !wide && size.height >= HOUR_WIND_FROM_PX,
    };
    const dayNames = nextDays.map((day) => weekday.format(new Date(`${day.date}T12:00`)));

    // The location name; with several locations it's a button that switches to the next one.
    const location =
      count > 1 ? (
        <TextButton
          title={`Show ${data.locations[(selected + 1) % count]!.name}`}
          onClick={() => setSelected((selected + 1) % count)}
        >
          {place.name} <span className="sdk-faint">⇄ {(selected % count) + 1}/{count}</span>
        </TextButton>
      ) : (
        <span>{place.name}</span>
      );

    const current = (
      <div style={{ display: "flex", alignItems: "center", gap: 16, flex: "none" }}>
        <span style={{ fontSize: wide ? "min(50cqh, 8cqw)" : "min(18cqh, 15cqw)", lineHeight: 1 }}>{now.icon}</span>
        <div>
          <div style={{ fontSize: wide ? "min(42cqh, 7cqw)" : "min(16cqh, 13cqw)", fontWeight: 500, lineHeight: 1 }}>
            {place.temperature}°
          </div>
          <div className="sdk-muted" style={{ fontSize: 12, marginTop: 4, whiteSpace: "nowrap" }}>
            {now.text} · feels {place.feelsLike}°
          </div>
        </div>
      </div>
    );

    const rainLine = (
      <div style={{ fontSize: 12, color: rain.wet ? "var(--info)" : "var(--muted)", whiteSpace: "nowrap" }}>
        {rain.wet ? "🌧 " : ""}
        {rain.text}
      </div>
    );

    const info = (
      <div className="sdk-muted" style={{ flex: "none", fontSize: 12, lineHeight: 1.6, textAlign: wide ? "left" : "right" }}>
        <div>{location}</div>
        <div>
          {today && `High ${today.max}° · Low ${today.min}° · `}
          Wind {place.wind} m/s {place.windFrom}
        </div>
        {place.sun.rise && place.sun.set && (
          <div>
            Sunrise {place.sun.rise} · Sunset {place.sun.set}
          </div>
        )}
        {rainLine}
      </div>
    );

    // Smaller panels: just the location and the rain summary.
    const brief = (
      <div className="sdk-muted" style={{ flex: "none", fontSize: 12, lineHeight: 1.6 }}>
        <div>{location}</div>
        {rainLine}
      </div>
    );

    // Wide: current | info | hours | days, side by side.
    if (wide) {
      return (
        <Split>
          {current}
          {atLeast(size.tier, "m") ? info : brief}
          <div className="sdk-fill" style={{ alignSelf: "center" }}>
            <HourlyStrip hours={place.hourly} dayNames={dayNames} details={hourDetails} />
          </div>
          {showDays && <DayRow days={nextDays} big={bigDays} />}
        </Split>
      );
    }

    // Stacked: current conditions (+ info on the right), one row of hours, the next days — spread over the height.
    return (
      <Split style={{ gap: 10, justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {current}
          {atLeast(size.tier, "m") && <div style={{ marginLeft: "auto" }}>{info}</div>}
        </div>
        {!atLeast(size.tier, "m") && brief}
        <HourlyStrip hours={place.hourly} dayNames={dayNames} details={hourDetails} />
        {showDays && <DayRow days={nextDays} big={bigDays} />}
      </Split>
    );
  },
});
