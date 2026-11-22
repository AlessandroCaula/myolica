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
/**
 * The unit systems of the Units setting: what each is called, what Open-Meteo is asked for, and the units shown.
 * Temperature and wind come from Open-Meteo in the chosen system; rain always comes in mm (the wet/dry limits above
 * are in mm) and is converted only when shown.
 */
export const UNIT_SYSTEMS = {
  metric: { label: "Metric (°C, m/s, mm)", temperatureApi: "celsius", windApi: "ms", wind: "m/s", rain: "mm" },
  imperial: {
    label: "Imperial (°F, mph, inches)",
    temperatureApi: "fahrenheit",
    windApi: "mph",
    wind: "mph",
    rain: "in",
  },
} as const;
export type Units = keyof typeof UNIT_SYSTEMS;
/** The Units setting's choices: automatic, then the systems. */
export const UNIT_CHOICES = ["auto", ...Object.keys(UNIT_SYSTEMS)] as ("auto" | Units)[];

/** Time zones of the countries that use imperial units for the weather: the US, Liberia and Myanmar. */
const IMPERIAL_ZONES =
  /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Juneau|Sitka|Metlakatla|Nome|Yakutat|Adak|Boise|Detroit|Menominee|Indiana\/\w+|Kentucky\/\w+|North_Dakota\/\w+)|Pacific\/Honolulu|Africa\/Monrovia|Asia\/Yangon)$/;

/** The units for "auto": imperial in those countries' time zones, metric everywhere else (and without a zone). */
export const unitsForZone = (zone: string | undefined): Units =>
  zone && IMPERIAL_ZONES.test(zone) ? "imperial" : "metric";

/**
 * A rain amount without its unit: mm with one decimal below 10 ("2.4", "14"), or inches with two decimals below 1
 * ("0.09", "1.2"; never "0.00" for a wet hour).
 */
export function rainAmount(mm: number, units: Units): string {
  if (units === "metric") return mm >= 10 ? Math.round(mm).toString() : mm.toFixed(1);
  const inches = mm / 25.4;
  return inches >= 1 ? inches.toFixed(1) : Math.max(inches, 0.01).toFixed(2);
}

/** With its unit: "2.4 mm", "0.09 in". */
export const rainText = (mm: number, units: Units) => `${rainAmount(mm, units)} ${UNIT_SYSTEMS[units].rain}`;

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

/** "Rain now · 1.2 mm · again 14:00", "Rain 23:00 · 6.2 mm" or "No rain next 24 h": short, to fit beside the temperature. */
export function rainSummary(hours: Hour[], units: Units): { text: string; wet: boolean } {
  const [first, second] = rainSpells(hours);
  if (!first) return { text: `No rain next ${hours.length} h`, wet: false };
  const from = (i: number) => `${hh(hours[i]!.hour)}:00`;
  if (first.start > 0) return { text: `Rain ${from(first.start)} · ${rainText(first.total, units)}`, wet: true };
  const again = second ? ` · again ${from(second.start)}` : "";
  return { text: `Rain now · ${rainText(first.total, units)}${again}`, wet: true };
}
