import { useMemo, type ReactNode } from "react";
import { timeZoneCity } from "../../sdk/settings";

type Zone = { name: string; label: string };

/**
 * A time zone setting as a dropdown of every zone this browser knows, grouped by region ("Europe") and shown as
 * "Rome · UTC+1". It's the system's own dropdown, so typing a city's first letters jumps to it.
 */
export function TimeZoneField(props: { label: string; help: ReactNode; value: string; onChange: (value: string) => void }) {
  const regions = useMemo(zonesByRegion, []);
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(event) => props.onChange(event.currentTarget.value)}>
        <option value="">This computer's time zone</option>
        {[...regions].map(([region, zones]) => (
          <optgroup key={region} label={region}>
            {zones.map((zone) => (
              <option key={zone.name} value={zone.name}>
                {zone.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {props.help}
    </label>
  );
}

/** Region → its zones by city name. Built when the form opens: the offsets are today's (summer time included). */
function zonesByRegion(): Map<string, Zone[]> {
  const now = new Date();
  const regions = new Map<string, Zone[]>();
  for (const name of Intl.supportedValuesOf("timeZone")) {
    const region = name.includes("/") ? name.slice(0, name.indexOf("/")) : "Other";
    const zones = regions.get(region) ?? [];
    zones.push({ name, label: `${timeZoneCity(name)} · ${offset(name, now)}` });
    regions.set(region, zones);
  }
  for (const zones of regions.values()) zones.sort((a, b) => a.label.localeCompare(b.label));
  return new Map([...regions].sort(([a], [b]) => a.localeCompare(b)));
}

/** "UTC+1", "UTC+5:30", "UTC" for a zone at this moment. */
function offset(timeZone: string, date: Date): string {
  const part = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName")?.value;
  return (part ?? "GMT").replace("GMT", "UTC");
}
