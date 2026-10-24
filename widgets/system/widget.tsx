import {
  atLeast,
  defineWidget,
  formatBytes,
  formatDuration,
  formatPercent,
  KeyValue,
  Meter,
  Split,
  toneFor,
} from "@myolica/sdk";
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
  minSize: { w: 2, h: 1 },

  Component({ data, size }) {
    const { battery, disk } = data;
    const batteryState = battery && (battery.charging ? "charging" : battery.pluggedIn ? "plugged in" : "on battery");

    const brief = size.tier === "xs"; // just percentages
    const diskFraction = disk.used / disk.total;

    const standalone = !atLeast(size.tier, "m");
    const meters = (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: brief ? 6 : 12,
          justifyContent: "center",
          height: standalone ? "100%" : undefined,
        }}
      >
        <Meter
          label="Disk"
          value={diskFraction}
          text={brief ? formatPercent(diskFraction) : `${formatBytes(disk.used, 0)} / ${formatBytes(disk.total, 0)}`}
        />
        {battery && (
          <Meter
            label="Battery"
            value={battery.level}
            tone={toneFor(battery.level, BATTERY_THRESHOLDS)}
            text={brief ? formatPercent(battery.level) : `${formatPercent(battery.level)} · ${batteryState}`}
          />
        )}
      </div>
    );
    if (standalone) return meters;

    return (
      <Split style={{ gap: 12 }}>
        <KeyValue
          items={[
            [data.hostname, data.osVersion],
            ["Uptime", formatDuration(data.uptime)],
          ]}
        />
        {meters}
      </Split>
    );
  },
});
