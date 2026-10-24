import { defineWidget, formatBytes, MetricView, SIZES } from "@myolica/sdk";
import type { NetworkData } from "./server";

const rate = (bytesPerSecond: number) => `${formatBytes(bytesPerSecond)}/s`;

export default defineWidget<NetworkData>()({
  title: "Network",
  description: "Download and upload speed of the active connection, with its address and recent history.",
  sizes: SIZES.compact,
  defaultSize: "large",

  // small: both speeds · medium: download + chart, upload under it · large: + connection and peak
  Component({ data, size }) {
    if (size.name === "small") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", fontSize: "min(22cqh, 15cqw)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          <span>↓ {rate(data.down)}</span>
          <span className="sdk-muted">↑ {rate(data.up)}</span>
        </div>
      );
    }
    // The chart is scaled to its own peak, which the large layout states, so it isn't an unlabelled line.
    const peak = Math.max(...data.history, 1);
    return (
      <MetricView
        size={size}
        value={`↓ ${rate(data.down)}`}
        tone="info"
        history={data.history.map((value) => value / peak)}
        label={`↑ ${rate(data.up)}`}
        details={`${data.port} · ${data.address} · peak ↓ ${rate(peak)}`}
      />
    );
  },
});
