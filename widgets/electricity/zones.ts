// Electricity is priced per bidding zone: one per country, except Denmark, Italy, Norway and Sweden, which
// have several. A country name means the zone of its capital; a zone code picks any other.

/** Each country by name (as the settings save it) and the zone of its capital. */
const COUNTRIES: Record<string, string> = {
  Austria: "AT",
  Belgium: "BE",
  Bulgaria: "BG",
  Croatia: "HR",
  Czechia: "CZ",
  Denmark: "DK2",
  Estonia: "EE",
  Finland: "FI",
  France: "FR",
  Germany: "DE-LU",
  Greece: "GR",
  Hungary: "HU",
  Italy: "IT-Centre-South",
  Latvia: "LV",
  Lithuania: "LT",
  Luxembourg: "DE-LU",
  Montenegro: "ME",
  Netherlands: "NL",
  Norway: "NO1",
  Poland: "PL",
  Portugal: "PT",
  Romania: "RO",
  Serbia: "RS",
  Slovakia: "SK",
  Slovenia: "SI",
  Spain: "ES",
  Sweden: "SE3",
  Switzerland: "CH",
};

/** The countries above by the time zone of their capital, for the "automatic" choice. */
const TIME_ZONES: Record<string, string> = {
  "Europe/Vienna": "Austria",
  "Europe/Brussels": "Belgium",
  "Europe/Sofia": "Bulgaria",
  "Europe/Zagreb": "Croatia",
  "Europe/Prague": "Czechia",
  "Europe/Copenhagen": "Denmark",
  "Europe/Tallinn": "Estonia",
  "Europe/Helsinki": "Finland",
  "Europe/Paris": "France",
  "Europe/Berlin": "Germany",
  "Europe/Athens": "Greece",
  "Europe/Budapest": "Hungary",
  "Europe/Rome": "Italy",
  "Europe/Riga": "Latvia",
  "Europe/Vilnius": "Lithuania",
  "Europe/Luxembourg": "Luxembourg",
  "Europe/Podgorica": "Montenegro",
  "Europe/Amsterdam": "Netherlands",
  "Europe/Oslo": "Norway",
  "Europe/Warsaw": "Poland",
  "Europe/Lisbon": "Portugal",
  "Europe/Bucharest": "Romania",
  "Europe/Belgrade": "Serbia",
  "Europe/Bratislava": "Slovakia",
  "Europe/Ljubljana": "Slovenia",
  "Europe/Madrid": "Spain",
  "Europe/Stockholm": "Sweden",
  "Europe/Zurich": "Switzerland",
};

/** The setting's first choice: the country of this computer's time zone. */
export const AUTO_ZONE = "auto";

/** "Europe/Warsaw" → "Poland"; undefined outside the countries with prices. */
export const countryForTimeZone = (zone: string | undefined) => (zone ? TIME_ZONES[zone] : undefined);

/** The zones besides each country's own, by code. */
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

/** Every choice for the settings dropdown: automatic, then the countries (by name) and the other zones (by code), by label. */
export const ZONE_OPTIONS: readonly string[] = [
  AUTO_ZONE,
  ...[...Object.keys(COUNTRIES), ...OTHER_ZONES].sort((a, b) => zoneLabel(a).localeCompare(zoneLabel(b))),
];

/** How a choice reads in the dropdown, so a country's zones sort together: "Sweden · SE3", "Sweden · SE1". */
export function zoneLabel(value: string): string {
  if (value === AUTO_ZONE) return "Automatic (this computer's country)";
  const country = COUNTRIES[value];
  if (country) return `${value} · ${country}`;
  const owner = Object.entries(COUNTRIES).find(([, zone]) => zone.slice(0, 2) === value.slice(0, 2))?.[0];
  return owner ? `${owner} · ${value}` : value;
}

/**
 * The bidding zone for a choice from the settings — a country ("Italy" → IT-Centre-South) or a zone code ("DK1") —
 * and how to name it on the widget.
 */
export function zoneFor(choice: string): { code: string; name: string } {
  return { code: COUNTRIES[choice] ?? choice, name: choice };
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
