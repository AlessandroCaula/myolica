import { useMemo } from "react";
import { defineSettings, defineWidget, SIZES, timeZoneCity, useNow } from "@myolica/sdk";

const settings = defineSettings({
  showSeconds: { type: "boolean", default: false, label: "Show seconds" },
  hour12: { type: "boolean", default: false, label: "12-hour clock" },
  timeZone: {
    type: "timeZone",
    default: "",
    label: "Time zone",
    description: 'The city whose time to show. One time zone per widget: add another widget for more. Example: "Rome".',
  },
});

/** Splits "1:30 PM" into the time and the day period, so AM/PM can be shown smaller. */
function splitTime(formatter: Intl.DateTimeFormat, date: Date): { time: string; period?: string } {
  const parts = formatter.formatToParts(date);
  return {
    time: parts.filter((part) => part.type !== "dayPeriod").map((part) => part.value).join("").trim(),
    period: parts.find((part) => part.type === "dayPeriod")?.value,
  };
}

/**
 * The largest font size at which the text still fits on one line: as tall as `heightShare` of the
 * panel, but never wider than it. Widths are in em, measured in the system font at this weight and spacing:
 * a tabular digit is 0.57 em, a separator (":", ".") about 0.2 em, AM/PM letters 0.3 em at their smaller size.
 */
function fitFontSize(time: string, period: string | undefined, heightShare: number): string {
  const digits = time.replace(/\D/g, "").length;
  const widthEm = digits * 0.57 + (time.length - digits) * 0.2 + (period ? 0.15 + period.length * 0.3 : 0);
  return `min(${heightShare}cqh, ${Math.floor(92 / widthEm)}cqw)`;
}

export default defineWidget()({
  title: "Clock",
  description: "The time and date, here or in another time zone.",
  sizes: SIZES.compact,
  defaultSize: "large",
  card: false,
  // The text is sized to the panel (cqh/cqw), so it fills any panel by itself. Enlarging it too would be
  // redundant, and WebKit (Safari, the app) applies the enlargement on top: the time overflowed the panel.
  scale: false,
  settings,

  // small: the time · medium: time + short date · large: time + full date
  Component({ settings, size }) {
    // Re-render once a minute unless seconds are shown.
    const now = useNow(settings.showSeconds ? 1_000 : 60_000);
    const timeZone = settings.timeZone || undefined;
    const fullDate = size.name === "large";

    const [time, date] = useMemo(
      () => [
        new Intl.DateTimeFormat(undefined, {
          hour: settings.hour12 ? "numeric" : "2-digit",
          minute: "2-digit",
          second: settings.showSeconds ? "2-digit" : undefined,
          hour12: settings.hour12,
          timeZone,
        }),
        new Intl.DateTimeFormat(undefined, {
          weekday: fullDate ? "long" : "short",
          day: "numeric",
          month: fullDate ? "long" : "short",
          timeZone,
        }),
      ],
      [settings.showSeconds, settings.hour12, timeZone, fullDate],
    );

    const { time: clock, period } = splitTime(time, now);
    const timeText = (
      <div
        style={{
          fontSize: fitFontSize(clock, period, size.name === "small" ? 70 : 64),
          fontWeight: 300,
          lineHeight: 1,
          letterSpacing: "-0.03em",
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
        }}
      >
        {clock}
        {period && (
          <span className="sdk-muted" style={{ marginLeft: "0.15em", fontSize: "0.4em", fontWeight: 400, letterSpacing: 0 }}>
            {period}
          </span>
        )}
      </div>
    );
    if (size.name === "small") return <div style={{ display: "grid", placeItems: "center", height: "100%" }}>{timeText}</div>;

    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "4cqh", height: "100%" }}>
        {timeText}
        <div className="sdk-muted" style={{ fontSize: "min(14cqh, 6cqw)" }}>
          {date.format(now)}
          {/* Another zone than this computer's is named, so several clocks can be told apart. */}
          {timeZone && ` · ${timeZoneCity(timeZone)}`}
        </div>
      </div>
    );
  },
});
