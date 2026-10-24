import { useMemo } from "react";
import { atLeast, defineSettings, defineWidget, useNow } from "@myolica/sdk";

const settings = defineSettings({
  showSeconds: { type: "boolean", default: false, label: "Show seconds" },
  hour12: { type: "boolean", default: false, label: "12-hour clock" },
  timeZone: { type: "string", default: "", label: "Time zone", description: 'IANA name, e.g. "Europe/Copenhagen". Empty = local.' },
});

export default defineWidget<undefined, typeof settings>({
  title: "Clock",
  description: "Time and date. Runs entirely in the browser.",
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 2, h: 1 },
  chrome: false,
  settings,

  Component({ settings, size }) {
    // Re-render once a minute unless seconds are shown.
    const now = useNow(settings.showSeconds ? 1_000 : 60_000);
    const timeZone = settings.timeZone || undefined;
    const longDate = atLeast(size.tier, "m");

    const [time, date] = useMemo(
      () => [
        new Intl.DateTimeFormat(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: settings.showSeconds ? "2-digit" : undefined,
          hour12: settings.hour12,
          timeZone,
        }),
        new Intl.DateTimeFormat(undefined, {
          weekday: longDate ? "long" : "short",
          day: "numeric",
          month: longDate ? "long" : "short",
          timeZone,
        }),
      ],
      [settings.showSeconds, settings.hour12, timeZone, longDate],
    );

    const timeText = (fontSize: string) => (
      <div
        style={{ fontSize, fontWeight: 300, lineHeight: 1, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}
      >
        {time.format(now)}
      </div>
    );
    const dateText = (fontSize: string) => (
      <div className="sdk-muted" style={{ fontSize }}>
        {date.format(now)}
        {timeZone && longDate && ` · ${timeZone}`}
      </div>
    );

    // Tiny: just the time, as big as it fits.
    if (size.tier === "xs") {
      return <div style={{ display: "grid", placeItems: "center", height: "100%" }}>{timeText("min(80cqh, 30cqw)")}</div>;
    }

    // Wide strip: time and date side by side.
    if (size.shape === "wide") {
      return (
        <div style={{ display: "flex", alignItems: "center", gap: "4cqw", height: "100%" }}>
          {timeText("min(75cqh, 18cqw)")}
          {dateText("min(22cqh, 4.5cqw)")}
        </div>
      );
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "4cqh", height: "100%" }}>
        {timeText("min(55cqh, 26cqw)")}
        {dateText("min(14cqh, 6cqw)")}
      </div>
    );
  },
});
