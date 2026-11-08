import {
  defineSettings,
  defineWidget,
  localDay,
  NextButton,
  SIZES,
  tip,
  useChoice,
  useElementSize,
  type InferSettings,
} from "@myolica/sdk";
import {
  describe,
  hourLabels,
  rainAmount,
  rainSummary,
  rainText,
  UNIT_SYSTEMS,
  UNITS,
  WET_DAY_MM,
  WET_MM,
  weekday,
  type Day,
  type Hour,
  type HourLabel,
  type Units,
} from "./forecast";
import type { WeatherData } from "./server";

const settings = defineSettings({
  units: {
    type: "select",
    default: "metric",
    options: UNITS,
    optionLabel: (value) => UNIT_SYSTEMS[value as Units].label,
    label: "Units",
    description: `Temperature, wind and rain in metric or imperial units. Example: "${UNIT_SYSTEMS.imperial.label}".`,
  },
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
 * Every layout names the place (click: the next one). small → icon + temperature · medium → + description and
 * rain summary · tall → one row per hour, the next days · wide → the current weather beside the hours · large →
 * + high/low, wind and hours · forecast → the details beside the current weather, + the next days · full → +
 * chance of rain and wind per hour, bigger days.
 */
const sizes = {
  ...SIZES.compactTallWide,
  forecast: { w: 3, h: 2 },
  full: { w: 4, h: 3 },
};

/**
 * The layouts with hours: a panel taller than the layout shares the extra height evenly above, between and below
 * the rows (not all between them); the bottom row is kept a little off the edge when there's none.
 */
const SPREAD = { justifyContent: "space-evenly", paddingBottom: 6 } as const;

/** One row of hours, as many as fit the width. `extended` adds each hour's chance of rain and wind. */
function HourlyStrip({ hours, dayNames, extended, units }: { hours: Hour[]; dayNames: string[]; extended: boolean; units: Units }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const shown = box ? hours.slice(0, Math.max(3, Math.floor(box.width / HOUR_COLUMN_PX))) : [];
  // The rain line only takes space when some shown hour has rain.
  const anyRain = shown.some((h) => h.rain >= WET_MM);
  const labels = hourLabels(shown, dayNames);

  return (
    <div ref={ref} style={{ display: "flex", flex: "none" }}>
      {shown.map((h, i) => (
        <HourColumn key={i} hour={h} label={labels[i]!} showRain={anyRain} extended={extended} units={units} />
      ))}
    </div>
  );
}

/** One hour: time, icon, temperature, the rain when it rains (+ chance and wind when extended). */
function HourColumn(props: { hour: Hour; label: HourLabel; showRain: boolean; extended: boolean; units: Units }) {
  const { hour: h, label, showRain, extended, units } = props;
  const wind = `${h.wind} ${UNIT_SYSTEMS[units].wind}`;
  const strong = label.midnight;
  const { text, icon } = describe(h.code, h.isDay);
  const small = { fontSize: 11, fontVariantNumeric: "tabular-nums" } as const;
  return (
    <div
      {...tip(`${text} · ${h.chance}% chance of rain · wind ${wind}`)}
      style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}
    >
      <span className={strong ? undefined : "sdk-muted"} style={{ fontSize: 11, fontWeight: strong ? 600 : undefined }}>
        {label.text}
      </span>
      <span style={{ fontSize: 16, lineHeight: 1.2 }}>{icon}</span>
      <span style={{ fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{h.temperature}°</span>
      {showRain && (
        <span style={{ ...small, color: "var(--info)", minHeight: "1.3em" }}>{h.rain >= WET_MM ? rainAmount(h.rain, units) : ""}</span>
      )}
      {extended && (
        <>
          <span className="sdk-faint" style={small}>
            {h.chance}%
          </span>
          <span className="sdk-faint" style={small}>
            {wind}
          </span>
        </>
      )}
    </div>
  );
}

/** One row per hour, as many as fit the height: only whole rows show (`sdk-list-fill`). */
function HourRows({ hours, dayNames, units }: { hours: Hour[]; dayNames: string[]; units: Units }) {
  // The rain column only takes space when some hour has rain.
  const anyRain = hours.some((h) => h.rain >= WET_MM);
  const labels = hourLabels(hours, dayNames);
  // The list takes what's left of the column's height (not all of it, as `sdk-list-fill` would).
  return (
    <ul className="sdk-list sdk-list-fill" style={{ flex: "1 1 0", height: "auto", minHeight: 0, gap: 4, fontSize: 12 }}>
      {hours.map((h, i) => {
        const { midnight, text: label } = labels[i]!;
        const { text, icon } = describe(h.code, h.isDay);
        return (
          <li
            key={i}
            {...tip(`${text} · ${h.chance}% chance of rain`)}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, fontVariantNumeric: "tabular-nums" }}
          >
            <span className={midnight ? undefined : "sdk-muted"} style={{ width: "2.3em", fontWeight: midnight ? 600 : undefined }}>
              {label}
            </span>
            <span>{icon}</span>
            <span style={{ flex: 1, textAlign: "right" }}>{h.temperature}°</span>
            {anyRain && (
              <span style={{ width: "2.2em", textAlign: "right", fontSize: 11, color: "var(--info)" }}>
                {h.rain >= WET_MM ? rainAmount(h.rain, units) : ""}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The next days, one per row: for the tall layout. */
function DayRows({ days }: { days: Day[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
      {days.map((day) => {
        const d = describe(day.code);
        return (
          <div key={day.date} className="sdk-row" style={{ alignItems: "center", gap: 4 }} {...tip(d.text)}>
            <span className="sdk-muted" style={{ width: "2.3em" }}>
              {weekday.format(localDay(day.date))}
            </span>
            <span>{d.icon}</span>
            <span style={{ flex: 1, textAlign: "right", whiteSpace: "nowrap" }}>
              {day.max}° <span className="sdk-faint">{day.min}°</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** The next days: one compact line (the rain under each day's icon), or (`big`) a column per day. */
function DayStrip({ days, big, units }: { days: Day[]; big: boolean; units: Units }) {
  if (!big) {
    // The rain line only takes space when some day has rain.
    const anyRain = days.some((day) => day.rain >= WET_DAY_MM);
    return (
      <div className="sdk-row" style={{ flex: "none", fontSize: 12, justifyContent: "space-between", whiteSpace: "nowrap" }}>
        {days.map((day) => {
          const d = describe(day.code);
          return (
            <span key={day.date} style={{ display: "inline-grid", gridTemplateColumns: "auto auto auto", columnGap: 4 }} {...tip(d.text)}>
              <span className="sdk-muted">{weekday.format(localDay(day.date))}</span>
              <span>{d.icon}</span>
              <span>
                {day.max}°<span className="sdk-faint">/{day.min}°</span>
              </span>
              {anyRain && (
                // In the icon's column, centred under it; no width of its own, so it doesn't push the temperatures.
                <span style={{ gridColumn: 2, width: 0, justifySelf: "center", display: "flex", justifyContent: "center", fontSize: 11, color: "var(--info)" }}>
                  {day.rain >= WET_DAY_MM ? rainText(day.rain, units) : ""}
                </span>
              )}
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
          <div key={day.date} style={{ textAlign: "center", flex: 1, minWidth: 52 }} {...tip(d.text)}>
            <div className="sdk-muted">{weekday.format(localDay(day.date))}</div>
            <div style={{ fontSize: 18, margin: "2px 0" }}>{d.icon}</div>
            <div>
              {day.max}° <span className="sdk-faint">{day.min}°</span>
            </div>
            <div style={{ color: "var(--info)", minHeight: "1.4em" }}>{day.rain >= WET_DAY_MM ? rainText(day.rain, units) : ""}</div>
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
  defaultSize: "forecast",
  settings,

  Component({ data, size, settings }) {
    const { units } = settings;
    const [index, setIndex] = useChoice("location", data.locations.length);
    const place = data.locations[index]!;
    const now = describe(place.code, place.isDay);

    // Every layout names the place, and switches to the next one on click when there are several.
    const location = <NextButton names={data.locations.map((l) => l.name)} selected={index} onSelect={setIndex} />;
    // The place on its own line, above the weather.
    const placeLine = (
      <div className="sdk-muted sdk-ellipsis" style={{ fontSize: 12 }}>
        {location}
      </div>
    );

    if (size.name === "small") {
      return (
        <div className="sdk-col" style={{ alignItems: "center", justifyContent: "center", gap: 6 }}>
          <div className="sdk-muted sdk-ellipsis" style={{ fontSize: 11, maxWidth: "100%" }}>
            {location}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: "min(38cqh, 24cqw)", lineHeight: 1 }}>{now.icon}</span>
            <span style={{ fontSize: "min(38cqh, 24cqw)", fontWeight: 500, lineHeight: 1 }}>{place.temperature}°</span>
          </div>
        </div>
      );
    }

    // In the one-row layouts the icon and temperature take a larger share of the height (less in medium, which
    // also has a line above and one below them).
    const [iconSize, temperatureSize] =
      size.name === "medium"
        ? ["min(34cqh, 16cqw)", "min(28cqh, 14cqw)"]
        : size.name === "wide"
          ? ["min(48cqh, 16cqw)", "min(40cqh, 14cqw)"]
          : ["clamp(28px, 20cqh, 64px)", "clamp(24px, 17cqh, 56px)"];
    const current = (
      <div style={{ display: "flex", alignItems: "center", gap: 12, flex: "none" }}>
        <span style={{ fontSize: iconSize, lineHeight: 1 }}>{now.icon}</span>
        <div>
          <div style={{ fontSize: temperatureSize, fontWeight: 500, lineHeight: 1 }}>
            {place.temperature}°
          </div>
          <div className="sdk-muted" style={{ fontSize: 12, marginTop: 4, whiteSpace: "nowrap" }}>
            {now.text} · feels {place.feelsLike}°
          </div>
        </div>
      </div>
    );

    const rain = rainSummary(place.hourly, units);
    const rainLine = (
      <div className="sdk-ellipsis" {...tip(rain.text)} style={{ fontSize: 12, color: rain.wet ? "var(--info)" : "var(--muted)" }}>
        {rain.wet ? "🌧 " : ""}
        {rain.text}
      </div>
    );
    if (size.name === "medium") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 4 }}>
          {placeLine}
          {current}
          {rainLine}
        </div>
      );
    }

    const [today, ...nextDays] = place.daily;
    const dayNames = nextDays.map((day) => weekday.format(localDay(day.date)));
    const hours = <HourlyStrip hours={place.hourly} dayNames={dayNames} extended={size.name === "full"} units={units} />;
    const highLow = today && `High ${today.max}° · Low ${today.min}°`;
    const wind = `Wind ${place.wind} ${UNIT_SYSTEMS[units].wind} ${place.windFrom}`;

    if (size.name === "tall") {
      return (
        <div className="sdk-col" style={{ gap: 8, paddingBottom: 6 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "none" }}>
            {placeLine}
            <div className="sdk-row" style={{ alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 26, lineHeight: 1 }}>{now.icon}</span>
              <span style={{ fontSize: 26, fontWeight: 500, lineHeight: 1 }}>{place.temperature}°</span>
            </div>
            <div className="sdk-muted sdk-ellipsis" style={{ fontSize: 12 }} {...tip(`${now.text} · feels ${place.feelsLike}°`)}>
              {now.text}
            </div>
          </div>
          <HourRows hours={place.hourly} dayNames={dayNames} units={units} />
          <DayRows days={nextDays.slice(0, 3)} />
        </div>
      );
    }

    if (size.name === "wide") {
      return (
        <div className="sdk-row" style={{ alignItems: "center", gap: 16, height: "100%" }}>
          <div className="sdk-col" style={{ flex: "none", justifyContent: "center", gap: 4 }}>
            {placeLine}
            {current}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>{hours}</div>
        </div>
      );
    }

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

    // forecast and full: current conditions with the details beside them, the hours, the next days.
    return (
      <div className="sdk-col" style={{ ...SPREAD, gap: 10 }}>
        <div className="sdk-row" style={{ alignItems: "center" }}>
          {current}
          <div className="sdk-muted" style={{ fontSize: 12, lineHeight: 1.6, textAlign: "right", minWidth: 0 }}>
            <div>{location}</div>
            {highLow && <div>{highLow}</div>}
            <div>{wind}</div>
            {rainLine}
          </div>
        </div>
        {hours}
        <DayStrip days={nextDays} big={size.name === "full"} units={units} />
      </div>
    );
  },
});
