import {
  defineSettings,
  defineWidget,
  formatPercent,
  Sparkline,
  Stat,
  toneColor,
  toneFor,
  type InferSettings,
} from "@myolica/sdk";
import type { CpuData } from "./server";

const settings = defineSettings({
  showCores: { type: "boolean", default: false, label: "Show per-core bars" },
});

export type CpuSettings = InferSettings<typeof settings>;

export default defineWidget<CpuData, typeof settings>({
  title: "CPU",
  description: "Total CPU usage with a 2-minute history.",
  defaultSize: { w: 4, h: 2 },
  settings,

  Component({ data }) {
    const tone = toneFor(data.usage);
    return (
      <div className="sdk-col">
        <div className="sdk-row">
          <Stat value={formatPercent(data.usage)} tone={tone} />
          <span className="sdk-muted" style={{ fontSize: 12 }}>
            load {data.load.join(" · ")} · {data.cores} cores
          </span>
        </div>
        {data.perCore && <CoreBars values={data.perCore} />}
        <div className="sdk-fill">
          <Sparkline values={data.history} min={0} max={1} tone={tone} />
        </div>
      </div>
    );
  },
});

function CoreBars({ values }: { values: number[] }) {
  return (
    <div style={{ display: "flex", gap: 3, height: 18, alignItems: "flex-end" }}>
      {values.map((v, i) => (
        <div
          key={i}
          style={{
            flex: 1,
            height: `${Math.max(6, v * 100)}%`,
            borderRadius: 2,
            background: toneColor(toneFor(v)),
          }}
        />
      ))}
    </div>
  );
}
