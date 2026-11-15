// The dashboard's location (Settings → General), used by widgets that need a place (weather, daylight) when they
// don't have their own. Until one is typed, this computer's time zone ("Europe/Copenhagen"): no permission prompt,
// nothing sent anywhere, and usually close. `findPlace` looks a zone up as its city, in that zone ("Perth" in
// Australia/Perth, not Perth in Scotland).

import { isPlaceZone } from "../sdk/settings";
import type { DashboardSettings } from "./protocol";

/** The longest location kept, in characters. */
export const MAX_LOCATION = 100;

/** This computer's time zone, when it's a place. */
export function localZone(): string | undefined {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isPlaceZone(zone) ? zone : undefined;
}

/** The location to use: the one typed in Settings, else this computer's time zone. */
export function dashboardLocation(settings: DashboardSettings | undefined): string | undefined {
  return settings?.location || localZone();
}
