import { defineWidget, formatPercent, MetricView, SIZES, toneColor, toneFor } from "@myolica/sdk";
import type { CpuData } from "./server";

export default defineWidget<CpuData>()({
  title: "CPU",
  description: "CPU usage now, its recent history and the load per core.",
  source: "This computer",
  sizes: SIZES.compact,
  defaultSize: "large",

  Component({ data, size }) {
    return (
      <MetricView
        size={size}
        value={formatPercent(data.usage)}
        tone={toneFor(data.usage)}
        history={data.history}
        details={`load ${data.load.join(" · ")} · ${data.cores} cores`}
        extra={<CoreBars values={data.perCore} />}
      />
    );
  },
});

/** One bar per core, coloured by how busy it is. */
function CoreBars({ values }: { values: number[] }) {
  return (
    <div style={{ display: "flex", gap: 3, height: 18, alignItems: "flex-end" }}>
      {values.map((v, i) => (
        <div
          key={i}
          style={{ flex: 1, height: `${Math.max(6, v * 100)}%`, borderRadius: 2, background: toneColor(toneFor(v)) }}
        />
      ))}
    </div>
  );
}
