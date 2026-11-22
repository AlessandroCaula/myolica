import { defineSettings, defineWidget, SIZES, Stat, useNow } from "@myolica/sdk";
import { inWeeks, needsMinutes, parseTarget, remaining } from "./target";

const settings = defineSettings({
  name: {
    type: "string",
    default: "Christmas",
    label: "Name",
    description: 'What you\'re counting down to, shown with the days left. Example: "Summer holiday".',
  },
  date: {
    type: "string",
    default: "12-24",
    label: "Date",
    description:
      "The date, optionally with a time; month and day alone repeat every year. One date per widget: add another " +
      'widget for more. Example: "2026-11-30", "2026-12-14 09:00", "12-24".',
  },
});

const LONG_DATE = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const SHORT_DATE = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
const TIME = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

export default defineWidget()({
  title: "Countdown",
  description: "Days left until a date you care about.",
  sizes: SIZES.compact,
  defaultSize: "medium",
  settings,

  // small: what's left + name · medium: + the date · large: + full date and the span in weeks
  Component({ settings, size }) {
    // Hourly is enough for days; every minute only when a timed date is less than a day away. The step depends on
    // the target, so the time is read before `useNow` (which only schedules the next re-render here).
    const now = new Date();
    const target = parseTarget(settings.date, now);
    useNow(target && needsMinutes(target, now) ? 60_000 : 3_600_000);
    if (!target) return <div className="sdk-muted sdk-text-sm">Set a date in the settings, e.g. "2026-12-24".</div>;

    const { value, unit } = remaining(target, now);
    const time = target.timed ? ` ${TIME.format(target.date)}` : "";
    if (size.name === "small") return <Stat fill value={value} unit={unit} label={settings.name} />;
    if (size.name === "medium") {
      return (
        <div className="sdk-row" style={{ alignItems: "center", height: "100%", gap: 16 }}>
          <Stat value={value} unit={unit} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, minWidth: 0 }}>
            <span className="sdk-text-lg" style={{ fontWeight: 500 }}>
              {settings.name}
            </span>
            <span className="sdk-muted sdk-text-sm">
              {SHORT_DATE.format(target.date)}
              {time}
            </span>
          </div>
        </div>
      );
    }
    return (
      <div className="sdk-col" style={{ justifyContent: "center", gap: 8 }}>
        <span className="sdk-text-lg" style={{ fontWeight: 500 }}>
          {settings.name}
        </span>
        <Stat value={value} unit={unit} label={inWeeks(target, now)} />
        <span className="sdk-muted sdk-text-sm">
          {LONG_DATE.format(target.date)}
          {time}
        </span>
      </div>
    );
  },
});
