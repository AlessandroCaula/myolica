// Turning a place name from the settings into coordinates, for widgets about a location (weather, daylight).

import { fetchJson } from "./http";

export interface Place {
  /** The place's own name, e.g. "Copenhagen" for "copenhagen, dk". */
  name: string;
  latitude: number;
  longitude: number;
  /** IANA time zone, e.g. "Europe/Copenhagen", for showing its local times. */
  timeZone: string;
}

interface GeocodingResponse {
  results?: { name: string; latitude: number; longitude: number; timezone: string }[];
}

/** "Rome, IT" → the first match for "Rome" in Italy, from Open-Meteo's free place search (no key). */
export async function searchPlace(query: string, signal: AbortSignal): Promise<Place> {
  const [name = "", country] = query.split(",").map((part) => part.trim());
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({
    name,
    count: "1",
    language: "en",
    format: "json",
    ...(country && /^[A-Za-z]{2}$/.test(country) ? { countryCode: country.toUpperCase() } : {}),
  }).toString();
  const match = (await fetchJson<GeocodingResponse>(url, signal)).results?.[0];
  if (!match) throw new Error(`Location "${query}" not found`);
  return { name: match.name, latitude: match.latitude, longitude: match.longitude, timeZone: match.timezone };
}
