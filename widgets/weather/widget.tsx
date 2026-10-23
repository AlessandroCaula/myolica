import { defineSettings, defineWidget, Sparkline, type InferSettings } from "@myolica/sdk";
import type { WeatherData } from "./server";

const settings = defineSettings({
  location: { type: "string", default: "Kongens Lyngby", label: "Location name" },
  latitude: { type: "number", default: 55.7858, min: -90, max: 90, label: "Latitude" },
  longitude: { type: "number", default: 12.5236, min: -180, max: 180, label: "Longitude" },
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

export default defineWidget<WeatherData, typeof settings>({
  title: "Weather",
  description: "Current conditions and forecast from Open-Meteo (no API key needed).",
  defaultSize: { w: 4, h: 4 },
  settings,

  Component({ data, settings, size }) {
    const now = describe(data.code, data.isDay);
    const [today, ...nextDays] = data.daily;
    const { hours, temperature, precipitation } = data.hourly;
    const rainSoon = Math.max(0, ...precipitation.slice(0, 3));
    // Show at least an 8° range so a 1° wobble doesn't look like a cliff.
    const mid = (Math.min(...temperature) + Math.max(...temperature)) / 2;
    const half = Math.max(4, (Math.max(...temperature) - Math.min(...temperature)) / 2);

    return (
      <div className="sdk-col" style={{ gap: 12 }}>
        <div className="sdk-row" style={{ alignItems: "center", justifyContent: "flex-start", gap: 16 }}>
          <span style={{ fontSize: "min(22cqh, 18cqw)", lineHeight: 1 }}>{now.icon}</span>
          <div>
            <div style={{ fontSize: "min(20cqh, 16cqw)", fontWeight: 500, lineHeight: 1 }}>{data.temperature}°</div>
            <div className="sdk-muted" style={{ fontSize: 12, marginTop: 4 }}>
              {now.text} · feels {data.feelsLike}°
            </div>
          </div>
          <div className="sdk-muted" style={{ marginLeft: "auto", fontSize: 12, textAlign: "right", lineHeight: 1.6 }}>
            <div>{settings.location}</div>
            {today && (
              <div>
                H {today.max}° · L {today.min}°
              </div>
            )}
            <div>
              {data.wind} m/s{rainSoon >= 30 && ` · rain ${rainSoon}%`}
            </div>
          </div>
        </div>

        <div className="sdk-fill" style={{ display: "flex", flexDirection: "column", gap: 4, minHeight: 32 }}>
          <div className="sdk-fill">
            <Sparkline values={temperature} min={mid - half} max={mid + half} tone="warn" />
          </div>
          <div className="sdk-row sdk-faint" style={{ fontSize: 11 }}>
            {hours.filter((_, i) => i % 3 === 0).map((h, i) => (
              <span key={h}>
                {String(h).padStart(2, "0")}h {Math.round(temperature[i * 3]!)}°
              </span>
            ))}
          </div>
        </div>

        {size.h >= 4 && (
          <div className="sdk-row" style={{ fontSize: 12 }}>
            {nextDays.map((day) => {
              const d = describe(day.code);
              return (
                <div key={day.date} style={{ textAlign: "center", flex: 1 }} title={d.text}>
                  <div className="sdk-muted">{weekday.format(new Date(`${day.date}T12:00`))}</div>
                  <div style={{ fontSize: 18, margin: "2px 0" }}>{d.icon}</div>
                  <div>
                    {day.max}° <span className="sdk-faint">{day.min}°</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  },
});
