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
  montenegro: "ME",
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

/** The countries above by the time zone of their capital, for the "automatic" choice. */
const TIME_ZONES: Record<string, string> = {
  "Europe/Vienna": "austria",
  "Europe/Brussels": "belgium",
  "Europe/Sofia": "bulgaria",
  "Europe/Zagreb": "croatia",
  "Europe/Prague": "czechia",
  "Europe/Copenhagen": "denmark",
  "Europe/Tallinn": "estonia",
  "Europe/Helsinki": "finland",
  "Europe/Paris": "france",
  "Europe/Berlin": "germany",
  "Europe/Athens": "greece",
  "Europe/Budapest": "hungary",
  "Europe/Rome": "italy",
  "Europe/Riga": "latvia",
  "Europe/Vilnius": "lithuania",
  "Europe/Luxembourg": "luxembourg",
  "Europe/Podgorica": "montenegro",
  "Europe/Amsterdam": "netherlands",
  "Europe/Oslo": "norway",
  "Europe/Warsaw": "poland",
  "Europe/Lisbon": "portugal",
  "Europe/Bucharest": "romania",
  "Europe/Belgrade": "serbia",
  "Europe/Bratislava": "slovakia",
  "Europe/Ljubljana": "slovenia",
  "Europe/Madrid": "spain",
  "Europe/Stockholm": "sweden",
  "Europe/Zurich": "switzerland",
};

/** The setting's first choice: the country of this computer's time zone. */
export const AUTO_ZONE = "auto";

/** "Europe/Copenhagen" → "Denmark"; undefined outside the countries with prices. */
export const countryForTimeZone = (zone: string | undefined) => (zone && TIME_ZONES[zone] ? title(TIME_ZONES[zone]) : undefined);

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

/** "denmark" → "Denmark": the value the settings dropdown saves for a country. */
const title = (name: string) => name.replace(/\b\w/g, (letter) => letter.toUpperCase());

/** Every choice for the settings dropdown: automatic, then the countries (by name) and the other zones (by code), by label. */
export const ZONE_OPTIONS: readonly string[] = [
  AUTO_ZONE,
  ...[
    ...Object.keys(COUNTRIES)
      .filter((name) => name !== "czech republic") // the same zone as Czechia
      .map(title),
    ...OTHER_ZONES,
  ].sort((a, b) => zoneLabel(a).localeCompare(zoneLabel(b))),
];

/** How a choice reads in the dropdown, so a country's zones sort together: "Denmark · DK2", "Denmark · DK1". */
export function zoneLabel(value: string): string {
  if (value === AUTO_ZONE) return "Automatic (this computer's country)";
  const country = COUNTRIES[value.toLowerCase()];
  if (country) return `${value} · ${country}`;
  const owner = Object.entries(COUNTRIES).find(([, zone]) => zone.slice(0, 2) === value.slice(0, 2))?.[0];
  return owner ? `${title(owner)} · ${value}` : value;
}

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

/** Zones that don't use the euro, by the code's first two letters; every other zone (Bulgaria since 2026) does. */
const CURRENCIES: Record<string, string> = {
  CH: "CHF",
  CZ: "CZK",
  DK: "DKK",
  HU: "HUF",
  NO: "NOK",
  PL: "PLN",
  RO: "RON",
  RS: "RSD",
  SE: "SEK",
};

/** The currency of a zone's country ("DK1" → "DKK"). */
export const currencyOf = (zone: string) => CURRENCIES[zone.slice(0, 2)] ?? "EUR";
