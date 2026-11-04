// Weather helpers without UI: what a WMO weather code means, and when (and how much) it will rain.

import type { WeatherData } from "./server";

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

/** A weather code's description and icon (the night icon when it's dark, if there is one). */
export function describe(code: number, isDay = true): { text: string; icon: string } {
  const [text, day, night] = CODES[code] ?? ["Unknown", "❔"];
  return { text, icon: isDay ? day : (night ?? day) };
}

type Forecast = WeatherData["locations"][number];
export type Hour = Forecast["hourly"][number];
export type Day = Forecast["daily"][number];

/** Less than this many mm in an hour counts as dry. */
export const WET_MM = 0.1;
/** A day with less than this many mm shows no rain amount (a few drops aren't worth a line). */
export const WET_DAY_MM = 0.5;

export const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
/** 7 → "07" */
export const hh = (hour: number) => String(hour).padStart(2, "0");
/** Rain amount: one decimal below 10 mm ("2.4"), whole numbers above ("14"). */
export const mm = (amount: number) => (amount >= 10 ? Math.round(amount).toString() : amount.toFixed(1));

export type HourLabel = { text: string; midnight: boolean };

/** Each hour's label: "Now", the hour ("07"), or at midnight the name of the day it starts (`dayNames`: the next days'). */
export function hourLabels(hours: Hour[], dayNames: string[]): HourLabel[] {
  let midnights = 0;
  return hours.map((h, i) => {
    const midnight = i > 0 && h.hour === 0;
    if (midnight) midnights++;
    return { midnight, text: i === 0 ? "Now" : midnight ? (dayNames[midnights - 1] ?? "00") : hh(h.hour) };
  });
}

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
export function rainSummary(hours: Hour[]): { text: string; wet: boolean } {
  const [first, second] = rainSpells(hours);
  if (!first) return { text: `No rain next ${hours.length} h`, wet: false };
  const from = (i: number) => `${hh(hours[i]!.hour)}:00`;
  if (first.start > 0) return { text: `Rain from ${from(first.start)} · ${mm(first.total)} mm`, wet: true };
  const again = second ? ` · again from ${from(second.start)}` : "";
  return { text: `Rain now · ${mm(first.total)} mm${again}`, wet: true };
}
