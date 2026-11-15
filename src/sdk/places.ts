// Turning a place name from the settings into coordinates, for widgets about a location (weather, daylight).

import { fetchJson } from "./http";
import { isPlaceZone, timeZoneCity } from "./settings";

export interface Place {
  /** The place's own name, e.g. "Copenhagen" for "copenhagen, dk". */
  name: string;
  latitude: number;
  longitude: number;
  /** IANA time zone, e.g. "Europe/Copenhagen", for showing its local times. */
  timeZone: string;
}

interface Match {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

/** Of the matches, the one in `zone` when looking up a time zone's city; else the first. */
export const pickMatch = (matches: readonly Match[], zone?: string) => matches.find((m) => m.timezone === zone) ?? matches[0];

/**
 * "Rome, IT" → the first match for "Rome" in Italy; a time zone ("Australia/Perth") → its city in that zone. From
 * Open-Meteo's free place search (no key).
 */
export async function searchPlace(query: string, signal: AbortSignal): Promise<Place> {
  const zone = isPlaceZone(query) ? query : undefined;
  const [name = "", country] = zone ? [timeZoneCity(zone)] : query.split(",").map((part) => part.trim());
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({
    name,
    // A city named after a zone has namesakes elsewhere: enough to find the one in the zone.
    count: zone ? "10" : "1",
    language: "en",
    format: "json",
    ...(country && /^[A-Za-z]{2}$/.test(country) ? { countryCode: country.toUpperCase() } : {}),
  }).toString();
  const match = pickMatch((await fetchJson<{ results?: Match[] }>(url, signal)).results ?? [], zone);
  if (!match) throw new Error(`Location "${zone ? name : query}" not found`);
  return { name: match.name, latitude: match.latitude, longitude: match.longitude, timeZone: match.timezone };
}
