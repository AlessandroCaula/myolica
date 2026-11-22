import { type ReactNode, useMemo } from "react";
import { timeZoneCity } from "../../sdk/settings";
import { type Choice, Select } from "./Select";

/** A time zone setting: every zone this browser knows, grouped by region and shown as "Rome · UTC+1", searchable. */
export function TimeZoneField(props: {
  label: string;
  help: ReactNode;
  value: string;
  onChange: (value: string) => void;
}) {
  const choices = useMemo(zoneChoices, []);
  return (
    <Select label={props.label} help={props.help} value={props.value} choices={choices} onChange={props.onChange} />
  );
}

/** This computer's zone first, then each region's zones by city. The offsets are today's (summer time included). */
function zoneChoices(): Choice[] {
  const now = new Date();
  const zones = Intl.supportedValuesOf("timeZone").map((name) => ({
    value: name,
    label: `${timeZoneCity(name)} · ${offset(name, now)}`,
    group: name.includes("/") ? name.slice(0, name.indexOf("/")) : "Other",
  }));
  zones.sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
  return [{ value: "", label: "This computer's time zone" }, ...zones];
}

/** "UTC+1", "UTC+5:30", "UTC" for a zone at this moment. */
function offset(timeZone: string, date: Date): string {
  const part = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName")?.value;
  return (part ?? "GMT").replace("GMT", "UTC");
}
