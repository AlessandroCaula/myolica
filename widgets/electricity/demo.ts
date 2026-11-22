// Invented prices for the README's pictures (demo mode): Energy-Charts limits requests, and the pictures ask for the
// same prices several times at once. A typical winter day: cheap at night and midday, dear in the morning and early
// evening. Always in euro, saying so for a zone with its own currency.

import type { DemoContext } from "@myolica/sdk/server";
import type { Result } from "./server";
import type { ElectricitySettings } from "./widget";
import { AUTO_ZONE, currencyOf, zoneFor } from "./zones";

/** € cent/kWh by hour of the day. */
const DAY_SHAPE = [
  9.8, 9.1, 8.7, 8.5, 8.9, 10.4, 14.2, 18.6, 21.3, 17.9, 13.5, 11.2, 10.1, 10.6, 12.3, 15.8, 19.9, 24.6, 26.1, 22.4,
  17.3, 14.1, 12.2, 10.9,
];

export function demo({ settings, now }: DemoContext<ElectricitySettings>): Result {
  const today = new Date(now);
  // Today and tomorrow (published by now), tomorrow a little cheaper. Each hour by the clock, so a day with a
  // daylight-saving change still has its hours in place.
  const hours = [0, 1].flatMap((day) =>
    DAY_SHAPE.map((price, hour) => ({
      time: new Date(today.getFullYear(), today.getMonth(), today.getDate() + day, hour).getTime(),
      price: Math.round(price * (day === 0 ? 1 : 0.92) * 100) / 100,
    })),
  );
  const zone = zoneFor(settings.zone === AUTO_ZONE ? "Germany" : settings.zone);
  const note = settings.currency !== "euro" && currencyOf(zone.code) !== "EUR" ? "Sample prices, shown in euro" : "";
  return { zone, unit: "€ cent/kWh", note, hours };
}
