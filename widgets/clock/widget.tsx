import { useMemo } from "react";
import { defineSettings, defineWidget, useNow } from "@myolica/sdk";

const settings = defineSettings({
  showSeconds: { type: "boolean", default: false, label: "Show seconds" },
  hour12: { type: "boolean", default: false, label: "12-hour clock" },
  timeZone: { type: "string", default: "", label: "Time zone", description: 'IANA name, e.g. "Europe/Copenhagen". Empty = local.' },
});

export default defineWidget<undefined, typeof settings>({
  title: "Clock",
  description: "Time and date. Runs entirely in the browser.",
  defaultSize: { w: 4, h: 2 },
  chrome: false,
  settings,

  Component({ settings }) {
    // Re-render once a minute unless seconds are shown.
    const now = useNow(settings.showSeconds ? 1_000 : 60_000);
    const timeZone = settings.timeZone || undefined;

    const [time, date] = useMemo(
      () => [
        new Intl.DateTimeFormat(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: settings.showSeconds ? "2-digit" : undefined,
          hour12: settings.hour12,
          timeZone,
        }),
        new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", timeZone }),
      ],
      [settings.showSeconds, settings.hour12, timeZone],
    );

    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
        <div
          style={{
            fontSize: "min(55cqh, 26cqw)",
            fontWeight: 300,
            lineHeight: 1,
            letterSpacing: "-0.03em",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {time.format(now)}
        </div>
        <div className="sdk-muted" style={{ fontSize: "min(14cqh, 6cqw)", marginTop: "4cqh" }}>
          {date.format(now)}
          {timeZone && ` · ${timeZone}`}
        </div>
      </div>
    );
  },
});
