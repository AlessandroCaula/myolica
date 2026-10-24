import { defineWidget, formatPercent, MetricView, SIZES, toneFor } from "@myolica/sdk";
import type { CpuData } from "./server";

export default defineWidget<CpuData>()({
  title: "CPU",
  description: "Total CPU usage with its recent history (60 updates).",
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
      />
    );
  },
});
