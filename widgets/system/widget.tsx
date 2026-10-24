import { defineWidget, formatBytes, formatDuration, formatPercent, KeyValue, Meter, SIZES, toneFor, useNow } from "@myolica/sdk";
import type { SystemData } from "./server";

/** Low battery is bad, so the scale is inverted compared to "usage" meters. */
const BATTERY_THRESHOLDS = [
  [0, "crit"],
  [0.2, "warn"],
  [0.4, "ok"],
] as const;

export default defineWidget<SystemData>()({
  title: "System",
  description: "Host, uptime, disk and battery.",
  sizes: SIZES.compact,
  defaultSize: "large",

  Component({ data, size }) {
    const { battery, disk } = data;
    const diskUsed = disk.used / disk.total;

    // small: just the two percentages
    if (size.name === "small") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center" }}>
          <KeyValue
            items={[
              ["Disk", formatPercent(diskUsed)],
              ...(battery ? [["Battery", formatPercent(battery.level)] as const] : []),
            ]}
          />
        </div>
      );
    }

    const batteryState = battery && (battery.charging ? "charging" : battery.pluggedIn ? "plugged in" : "on battery");
    const batteryTime = battery?.remaining && ` · ${battery.remaining} ${battery.charging ? "to full" : "left"}`;
    const meters = (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Meter label="Disk" value={diskUsed} text={`${formatBytes(disk.used, 0)} / ${formatBytes(disk.total, 0)}`} />
        {battery && (
          <Meter
            label="Battery"
            value={battery.level}
            tone={toneFor(battery.level, BATTERY_THRESHOLDS)}
            text={`${formatPercent(battery.level)} · ${batteryState}${batteryTime || ""}`}
          />
        )}
      </div>
    );

    // medium: the meters · large: host details + meters
    if (size.name === "medium") return <div className="sdk-col" style={{ justifyContent: "center" }}>{meters}</div>;
    return (
      <div className="sdk-col" style={{ justifyContent: "center", gap: 18 }}>
        <KeyValue
          items={[
            [data.hostname, data.osVersion],
            ["Uptime", <Uptime since={data.bootTime} />],
          ]}
        />
        {meters}
      </div>
    );
  },
});

/** Counts up in the browser, so only this text re-renders, once a minute. */
function Uptime({ since }: { since: number }) {
  const now = useNow(60_000);
  return <>{formatDuration((now.getTime() - since) / 1000)}</>;
}
