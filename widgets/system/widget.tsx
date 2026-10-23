import { defineWidget, formatBytes, formatDuration, formatPercent, KeyValue, Meter, toneFor } from "@myolica/sdk";
import type { SystemData } from "./server";

/** Low battery is bad, so the scale is inverted compared to "usage" meters. */
const BATTERY_THRESHOLDS = [
  [0, "crit"],
  [0.2, "warn"],
  [0.4, "ok"],
] as const;

export default defineWidget<SystemData>({
  title: "System",
  description: "Host, uptime, disk and battery.",
  defaultSize: { w: 4, h: 2 },

  Component({ data }) {
    const { battery, disk } = data;
    const batteryState = battery && (battery.charging ? "charging" : battery.pluggedIn ? "plugged in" : "on battery");

    return (
      <div className="sdk-col" style={{ gap: 12 }}>
        <KeyValue
          items={[
            [data.hostname, data.osVersion],
            ["Uptime", formatDuration(data.uptime)],
          ]}
        />
        <Meter
          label="Disk"
          value={disk.used / disk.total}
          text={`${formatBytes(disk.used, 0)} / ${formatBytes(disk.total, 0)}`}
        />
        {battery && (
          <Meter
            label="Battery"
            value={battery.level}
            tone={toneFor(battery.level, BATTERY_THRESHOLDS)}
            text={`${formatPercent(battery.level)} · ${batteryState}`}
          />
        )}
      </div>
    );
  },
});
