import {
  defineWidget,
  formatBytes,
  formatPercent,
  Sparkline,
  Split,
  Stat,
  Summary,
  toneFor,
  type Tone,
} from "@myolica/sdk";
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
  minSize: { w: 2, h: 1 },

  Component({ data, size }) {
    // On macOS, pressure is a better health signal than % used (the OS fills RAM on purpose).
    const tone = data.pressure ? PRESSURE_TONE[data.pressure] : toneFor(data.fraction);
    const details = [
      data.cached !== undefined && `${formatBytes(data.cached)} cached`,
      data.swapUsed ? `${formatBytes(data.swapUsed)} swap` : undefined,
      data.pressure && `pressure ${data.pressure}`,
    ].filter(Boolean);

    const percent = formatPercent(data.fraction);
    if (size.tier === "xs") return <Stat value={percent} tone={tone} />;

    return (
      <Split>
        <Summary>
          <Stat value={percent} tone={tone} label={`${formatBytes(data.used)} of ${formatBytes(data.total, 0)}`} />
          <span className="sdk-muted sdk-hide-below-m" style={{ fontSize: 12 }}>
            {details.join(" · ")}
          </span>
        </Summary>
        <div className="sdk-fill">
          <Sparkline values={data.history} min={0} max={1} tone={tone} />
        </div>
      </Split>
    );
  },
});
