import {
  type DataOf,
  defineServer,
  fetchJson,
  findPlace,
  localZone,
  parseNamedList,
  type ServerContext,
} from "@myolica/sdk/server";
import { UNIT_SYSTEMS, unitsForZone } from "./forecast";
import type { WeatherSettings } from "./widget";

// Open-Meteo: free, no API key. https://open-meteo.com/en/docs
interface OpenMeteoResponse {
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    is_day: 0 | 1;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    precipitation: number[];
    precipitation_probability: number[];
    weather_code: number[];
    is_day: (0 | 1)[];
    wind_speed_10m: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
  };
}

/** The widget shows as many hours as fit its width, up to this. */
const HOURS_AHEAD = 24;

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
/** Where the wind comes from, e.g. 225° → "SW". */
const compass = (degrees: number) => COMPASS[Math.round(degrees / 45) % 8]!;

/** Trim one location's forecast to what the UI shows. */
function toForecast(name: string, { current, hourly, daily }: OpenMeteoResponse) {
  // Hourly times are local "YYYY-MM-DDTHH:00"; start at the current hour.
  const start = Math.max(0, hourly.time.indexOf(`${current.time.slice(0, 13)}:00`));
  const end = start + HOURS_AHEAD;

  return {
    name,
    temperature: Math.round(current.temperature_2m),
    feelsLike: Math.round(current.apparent_temperature),
    code: current.weather_code,
    isDay: current.is_day === 1,
    wind: Math.round(current.wind_speed_10m),
    windFrom: compass(current.wind_direction_10m),
    hourly: hourly.time.slice(start, end).map((time, offset) => {
      const i = start + offset;
      return {
        hour: Number(time.slice(11, 13)),
        code: hourly.weather_code[i]!,
        isDay: hourly.is_day[i] === 1,
        temperature: Math.round(hourly.temperature_2m[i]!),
        /** Expected rain/snow in mm during this hour. */
        rain: oneDecimal(hourly.precipitation[i]!),
        /** Chance of any precipitation, 0–100. */
        chance: hourly.precipitation_probability[i]!,
        wind: Math.round(hourly.wind_speed_10m[i]!),
      };
    }),
    daily: daily.time.map((date, i) => ({
      date,
      code: daily.weather_code[i]!,
      max: Math.round(daily.temperature_2m_max[i]!),
      min: Math.round(daily.temperature_2m_min[i]!),
      rain: oneDecimal(daily.precipitation_sum[i]!),
    })),
  };
}

const server = defineServer({
  interval: "1h",
  // Open-Meteo updates its forecast about hourly and limits free use to 10,000 requests a day.
  minInterval: "5m",
  async fetch({ settings, signal, location }: ServerContext<WeatherSettings>) {
    // No place of its own: the dashboard's location.
    const own = parseNamedList(settings.locations);
    const queries = own.length > 0 ? own : location ? [{ value: location }] : [];
    if (queries.length === 0) throw new Error("Set your location in Settings → General");
    const units = settings.units === "auto" ? unitsForZone(localZone()) : settings.units;
    const places = await Promise.all(queries.map((q) => findPlace(q.value, signal)));

    // One request for every location: Open-Meteo accepts comma-separated coordinates.
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude: places.map((p) => p.latitude).join(","),
      longitude: places.map((p) => p.longitude).join(","),
      current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,is_day",
      hourly: "temperature_2m,precipitation,precipitation_probability,weather_code,is_day,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
      // Rain stays in mm (see UNIT_SYSTEMS).
      temperature_unit: UNIT_SYSTEMS[units].temperatureApi,
      wind_speed_unit: UNIT_SYSTEMS[units].windApi,
      timezone: "auto",
      // Today and the next 7 days (the widget shows as many as fit); further out, forecasts get unreliable.
      forecast_days: "8",
    }).toString();

    // A single location comes back as an object, several as an array.
    const response = await fetchJson<OpenMeteoResponse | OpenMeteoResponse[]>(url, signal);
    const forecasts = Array.isArray(response) ? response : [response];
    return {
      units,
      locations: forecasts.map((forecast, i) => toForecast(queries[i]!.name ?? places[i]!.name, forecast)),
    };
  },
});

export default server;
export type WeatherData = DataOf<typeof server>;
