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
  description: "Your computer: model, chip, memory, uptime, disk and battery.",
  source: "This computer",
  // small → disk and battery % · medium → their meters · large → + name, chip, memory, uptime ·
  // full → + model, CPU and GPU cores, battery health
  sizes: { ...SIZES.compact, full: { w: 4, h: 2 } },
  defaultSize: "large",

  Component({ data, size }) {
    const { battery, disk, hardware } = data;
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

    if (size.name === "medium") return <div className="sdk-col" style={{ justifyContent: "center" }}>{meters}</div>;

    const memory = `${formatBytes(hardware.memory, 0)} memory`;
    const uptime = ["Uptime", <Uptime since={data.bootTime} />] as const;
    if (size.name === "large") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 18 }}>
          <KeyValue items={[[data.hostname, hardware.osVersion], [hardware.chip, memory], uptime]} />
          {meters}
        </div>
      );
    }

    const health = hardware.batteryHealth;
    return (
      <div style={{ display: "flex", gap: 28, height: "100%", alignItems: "center" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <KeyValue
            items={[
              [data.hostname, hardware.osVersion],
              ...(hardware.model ? [["Model", hardware.model] as const] : []),
              ["Chip", hardware.chip],
              ["CPU", hardware.coreKinds ? `${hardware.cpuCores} cores (${hardware.coreKinds})` : `${hardware.cpuCores} cores`],
              ...(hardware.gpuCores ? [["GPU", `${hardware.gpuCores} cores`] as const] : []),
              ["Memory", formatBytes(hardware.memory, 0)],
              uptime,
            ]}
          />
        </div>
        <div className="sdk-col" style={{ flex: 1, minWidth: 0, height: "auto", gap: 12 }}>
          {meters}
          {health && (
            <span className="sdk-muted" style={{ fontSize: 12 }}>
              Battery health {health.condition.toLowerCase()} · {health.maxCapacity} capacity · {health.cycles} cycles
            </span>
          )}
        </div>
      </div>
    );
  },
});

/** Counts up in the browser, so only this text re-renders, once a minute. */
function Uptime({ since }: { since: number }) {
  const now = useNow(60_000);
  return <>{formatDuration((now.getTime() - since) / 1000)}</>;
}
