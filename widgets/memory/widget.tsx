import { defineWidget, formatBytes, formatPercent, MetricView, SIZES, toneFor, type Tone } from "@myolica/sdk";
import type { MemoryData } from "./server";

const PRESSURE_TONE: Record<NonNullable<MemoryData["pressure"]>, Tone> = {
  normal: "ok",
  warn: "warn",
  critical: "crit",
};

export default defineWidget<MemoryData>()({
  title: "Memory",
  description: "Memory in use, as Activity Monitor counts it, and its history.",
  source: "This computer",
  sizes: SIZES.compact,
  defaultSize: "large",

  Component({ data, size }) {
    const details = [
      data.cached !== undefined && `${formatBytes(data.cached)} cached`,
      data.swapUsed ? `${formatBytes(data.swapUsed)} swap` : undefined,
      data.pressure && `pressure ${data.pressure}`,
    ].filter(Boolean);

    return (
      <MetricView
        size={size}
        value={formatPercent(data.fraction)}
        // On macOS, pressure is a better health signal than % used (the OS fills RAM on purpose).
        tone={data.pressure ? PRESSURE_TONE[data.pressure] : toneFor(data.fraction)}
        history={data.history}
        label={`${formatBytes(data.used)} of ${formatBytes(data.total, 0)}`}
        details={details.join(" · ")}
      />
    );
  },
});
