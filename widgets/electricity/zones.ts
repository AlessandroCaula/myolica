// Electricity is priced per bidding zone: one per country, except Denmark, Italy, Norway and Sweden, which
// have several. A country name means the zone of its capital; a zone code picks any other.

const COUNTRIES: Record<string, string> = {
  austria: "AT",
  belgium: "BE",
  bulgaria: "BG",
  croatia: "HR",
  czechia: "CZ",
  "czech republic": "CZ",
  denmark: "DK2",
  estonia: "EE",
  finland: "FI",
  france: "FR",
  germany: "DE-LU",
  greece: "GR",
  hungary: "HU",
  italy: "IT-Centre-South",
  latvia: "LV",
  lithuania: "LT",
  luxembourg: "DE-LU",
  netherlands: "NL",
  norway: "NO1",
  poland: "PL",
  portugal: "PT",
  romania: "RO",
  serbia: "RS",
  slovakia: "SK",
  slovenia: "SI",
  spain: "ES",
  sweden: "SE3",
  switzerland: "CH",
};

/** Zones besides the countries' own, so a code can be typed in any case ("it-north"). */
const OTHER_ZONES = [
  "DK1",
  "IT-North",
  "IT-Centre-North",
  "IT-South",
  "IT-Calabria",
  "IT-Sicily",
  "IT-Sardinia",
  "NO2",
  "NO3",
  "NO4",
  "NO5",
  "SE1",
  "SE2",
  "SE4",
];

const ZONES = new Map([...Object.values(COUNTRIES), ...OTHER_ZONES].map((zone) => [zone.toLowerCase(), zone]));

/**
 * The bidding zone for what the user typed — a country ("italy" → IT-Centre-South) or a zone code ("dk1" → DK1) —
 * and how to name it on the widget ("Italy", "DK1").
 */
export function zoneFor(text: string): { code: string; name: string } {
  const typed = text.trim();
  const key = typed.toLowerCase();
  const country = COUNTRIES[key];
  if (country) return { code: country, name: typed.charAt(0).toUpperCase() + typed.slice(1) };
  const code = ZONES.get(key) ?? typed;
  return { code, name: code };
}
