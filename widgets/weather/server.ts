import { defineServer, fetchJson, type DataOf, type ServerContext } from "@myolica/sdk/server";
import type { WeatherSettings } from "./widget";

// Open-Meteo: free, no API key. https://open-meteo.com/en/docs
interface OpenMeteoResponse {
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    is_day: 0 | 1;
  };
  hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] };
}

const HOURS_AHEAD = 12;

const server = defineServer({
  interval: "15m",

  async fetch({ settings, signal }: ServerContext<WeatherSettings>) {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude: String(settings.latitude),
      longitude: String(settings.longitude),
      current: "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day",
      hourly: "temperature_2m,precipitation_probability",
      daily: "weather_code,temperature_2m_max,temperature_2m_min",
      temperature_unit: settings.units,
      wind_speed_unit: "ms",
      timezone: "auto",
      forecast_days: "4",
    }).toString();

    const { current, hourly, daily } = await fetchJson<OpenMeteoResponse>(url, signal);

    // Hourly times are local "YYYY-MM-DDTHH:00"; start at the current hour.
    const start = Math.max(0, hourly.time.indexOf(`${current.time.slice(0, 13)}:00`));
    const end = start + HOURS_AHEAD;

    return {
      temperature: Math.round(current.temperature_2m),
      feelsLike: Math.round(current.apparent_temperature),
      code: current.weather_code,
      isDay: current.is_day === 1,
      wind: Math.round(current.wind_speed_10m),
      hourly: {
        hours: hourly.time.slice(start, end).map((t) => Number(t.slice(11, 13))),
        temperature: hourly.temperature_2m.slice(start, end),
        precipitation: hourly.precipitation_probability.slice(start, end),
      },
      daily: daily.time.map((date, i) => ({
        date,
        code: daily.weather_code[i]!,
        max: Math.round(daily.temperature_2m_max[i]!),
        min: Math.round(daily.temperature_2m_min[i]!),
      })),
    };
  },
});

export default server;
export type WeatherData = DataOf<typeof server>;
