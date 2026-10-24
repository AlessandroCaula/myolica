import {
  atLeast,
  defineSettings,
  defineWidget,
  formatPercent,
  Sparkline,
  Split,
  Stat,
  Summary,
  toneColor,
  toneFor,
  type InferSettings,
} from "@myolica/sdk";
import type { CpuData } from "./server";

const settings = defineSettings({
  showCores: { type: "boolean", default: false, label: "Show per-core bars (medium size and up)" },
});

export type CpuSettings = InferSettings<typeof settings>;

export default defineWidget<CpuData, typeof settings>({
  title: "CPU",
  description: "Total CPU usage with a 2-minute history.",
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 2, h: 1 },
  settings,

  Component({ data, size }) {
    const tone = toneFor(data.usage);
    const usage = <Stat value={formatPercent(data.usage)} tone={tone} />;
    if (size.tier === "xs") return usage;

    const wide = size.shape === "wide";
    return (
      <Split>
        <Summary>
          {usage}
          <span className="sdk-muted sdk-hide-below-m" style={{ fontSize: 12 }}>
            load {data.load.join(" · ")} · {data.cores} cores
          </span>
        </Summary>
        {data.perCore && atLeast(size.tier, "m") && <CoreBars values={data.perCore} wide={wide} />}
        <div className="sdk-fill">
          <Sparkline values={data.history} min={0} max={1} tone={tone} />
        </div>
      </Split>
    );
  },
});

/** One bar per core: a thin strip when stacked, a full-height block when the panel is wide. */
function CoreBars({ values, wide }: { values: number[]; wide: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 3,
        alignItems: "flex-end",
        ...(wide ? { flex: "0 0 25%", height: "100%" } : { height: 18 }),
      }}
    >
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
