import { defineWidget, formatBytes, growingSize, MetricView, SIZES } from "@myolica/sdk";
import type { NetworkData } from "./server";

/**
 * A rate as its number and unit, the number at most four digits ("14.3", "512", "1023" KB/s) so the big value
 * always fits its panel on one line.
 */
function rateParts(bytesPerSecond: number) {
  const [number = "", unit] = formatBytes(bytesPerSecond).split(" ");
  return { number: Number(number) >= 100 ? Math.round(Number(number)).toString() : number, unit: `${unit}/s` };
}

const rate = (bytesPerSecond: number) => {
  const { number, unit } = rateParts(bytesPerSecond);
  return `${number} ${unit}`;
};

export default defineWidget<NetworkData>()({
  title: "Network",
  description: "Download and upload speed, IP address and history.",
  source: "This computer",
  sizes: SIZES.compact,
  defaultSize: "large",

  // small: both speeds · medium: download + chart, upload under it · large: + connection and peak
  Component({ data, size }) {
    if (size.name === "small") {
      // Floor `base`, not `lg`: a speed with its unit ("↑ 124.7 KB/s") must fit the width with Large text.
      return (
        <div
          className="sdk-col"
          style={{
            justifyContent: "center",
            fontSize: growingSize("base", 22, 15),
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          <span>↓ {rate(data.down)}</span>
          <span className="sdk-muted">↑ {rate(data.up)}</span>
        </div>
      );
    }
    // The chart is scaled to its own peak, which the large layout states, so it isn't an unlabelled line.
    const peak = Math.max(...data.history, 1);
    const down = rateParts(data.down);
    return (
      <MetricView
        size={size}
        value={`↓ ${down.number}`}
        unit={down.unit}
        tone="info"
        history={data.history.map((value) => value / peak)}
        label={`↑ ${rate(data.up)}`}
        details={`${data.port} · ${data.address} · peak ↓ ${rate(peak)}`}
      />
    );
  },
});
