import { defineWidget, formatBytes, formatPercent, Sparkline, Stat, toneFor, type Tone } from "@myolica/sdk";
import type { MemoryData } from "./server";

const PRESSURE_TONE: Record<NonNullable<MemoryData["pressure"]>, Tone> = {
  normal: "ok",
  warn: "warn",
  critical: "crit",
};

export default defineWidget<MemoryData>({
  title: "Memory",
  description: "RAM in use (like Activity Monitor's “Memory Used”), with a 5-minute history.",
  defaultSize: { w: 4, h: 2 },

  Component({ data }) {
    // On macOS, pressure is a better health signal than % used (the OS fills RAM on purpose).
    const tone = data.pressure ? PRESSURE_TONE[data.pressure] : toneFor(data.fraction);
    const details = [
      data.cached !== undefined && `${formatBytes(data.cached)} cached`,
      data.swapUsed ? `${formatBytes(data.swapUsed)} swap` : undefined,
      data.pressure && `pressure ${data.pressure}`,
    ].filter(Boolean);

    return (
      <div className="sdk-col">
        <div className="sdk-row">
          <Stat
            value={formatPercent(data.fraction)}
            tone={tone}
            label={`${formatBytes(data.used)} of ${formatBytes(data.total, 0)}`}
          />
          <span className="sdk-muted" style={{ fontSize: 12, textAlign: "right" }}>
            {details.join(" · ")}
          </span>
        </div>
        <div className="sdk-fill">
          <Sparkline values={data.history} min={0} max={1} tone={tone} />
        </div>
      </div>
    );
  },
});
