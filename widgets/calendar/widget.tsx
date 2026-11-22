import { defineSettings, defineWidget, type InferSettings, SIZES, TextButton, useNow } from "@myolica/sdk";
import { useEffect, useMemo, useState } from "react";
import { isWeekend, monthWeeks, rowWeek, sameDay, type WeekStart, weekOf } from "./dates";

const settings = defineSettings({
  weekStart: {
    type: "select",
    default: "Monday",
    options: ["Monday", "Sunday"] satisfies readonly WeekStart[],
    label: "Week starts on",
    description: "The first day of each week's row.",
  },
  weekNumbers: {
    type: "boolean",
    default: true,
    label: "Show week numbers",
    description: "Each week's number in the year, before its row.",
  },
});

type Settings = InferSettings<typeof settings>;

const ACCENT = "var(--accent)";
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, options);
const WEEKDAY = format({ weekday: "long" });
const WEEKDAY_LETTER = format({ weekday: "narrow" });
const MONTH = format({ month: "long" });
const MONTH_YEAR = format({ month: "long", year: "numeric" });
/** After browsing other months, the grid comes back to this one: the dashboard shouldn't stay on May. */
const BACK_AFTER_MS = 60_000;

export default defineWidget()({
  title: "Calendar",
  description: "Today's date, this week and this month, with week numbers.",
  sizes: SIZES.compact,
  defaultSize: "large",
  card: false,
  settings,

  // small: today · medium: today + this week · large: this month, with arrows to browse the others
  Component({ settings, size }) {
    // Checked hourly (on the hour), so the date turns over within the hour even after the Mac slept.
    const now = useNow(3_600_000);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (size.name === "small") return <Today date={today} settings={settings} />;
    if (size.name === "medium") {
      return (
        <div style={{ display: "flex", alignItems: "center", gap: "4cqw", height: "100%" }}>
          {/* Its own size container, so the tile sizes its text to its share of the panel. */}
          <div style={{ width: "36%", height: "100%", containerType: "size" }}>
            <Today date={today} settings={settings} />
          </div>
          <Week today={today} settings={settings} />
        </div>
      );
    }
    return <Month today={today} settings={settings} />;
  },
});

/** Weekday, day number, month (and week number). */
function Today({ date, settings }: { date: Date; settings: Settings }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        height: "100%",
        lineHeight: 1.1,
      }}
    >
      <span style={{ color: ACCENT, fontSize: "min(13cqh, 14cqw)", fontWeight: 600, textTransform: "uppercase" }}>
        {WEEKDAY.format(date)}
      </span>
      <span
        style={{ fontSize: "min(52cqh, 44cqw)", fontWeight: 300, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}
      >
        {date.getDate()}
      </span>
      <span className="sdk-muted" style={{ fontSize: "min(12cqh, 12cqw)", whiteSpace: "nowrap" }}>
        {MONTH.format(date)}
        {settings.weekNumbers && ` · W${rowWeek(weekOf(date, "Monday"))}`}
      </span>
    </div>
  );
}

/** The current week as one row: weekday letters over day numbers, today highlighted. */
function Week({ today, settings }: { today: Date; settings: Settings }) {
  const days = useMemo(() => weekOf(today, settings.weekStart), [today.getTime(), settings.weekStart]);
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        display: "grid",
        gridTemplateColumns: "repeat(7, 1fr)",
        rowGap: "6cqh",
        textAlign: "center",
        fontSize: "min(15cqh, 4.5cqw)",
      }}
    >
      {days.map((day) => (
        <span
          key={`l${day.getDay()}`}
          className={isWeekend(day) ? "sdk-faint" : "sdk-muted"}
          style={{ fontSize: "0.8em" }}
        >
          {WEEKDAY_LETTER.format(day)}
        </span>
      ))}
      {days.map((day) => (
        <DayNumber key={day.getTime()} day={day} today={today} />
      ))}
    </div>
  );
}

/**
 * Month grid with an optional week-number column; days of the neighbouring months are faint. The arrows show other
 * months (only on this screen, not saved); a minute after the last click, or a click on the month's name, it's back
 * to this one.
 */
function Month({ today, settings }: { today: Date; settings: Settings }) {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (offset === 0) return;
    const timer = setTimeout(() => setOffset(0), BACK_AFTER_MS);
    return () => clearTimeout(timer);
  }, [offset]);
  const shown = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const weeks = useMemo(
    () => monthWeeks(shown, settings.weekStart),
    [shown.getFullYear(), shown.getMonth(), settings.weekStart],
  );
  const columns = settings.weekNumbers ? "auto repeat(7, 1fr)" : "repeat(7, 1fr)";
  const cell = { display: "grid", placeItems: "center" } as const;

  return (
    <div className="sdk-col" style={{ gap: "3cqh" }}>
      <div className="sdk-row" style={{ fontSize: "min(8cqh, 7cqw)" }}>
        <span style={{ fontWeight: 600 }}>
          {offset === 0 ? (
            MONTH_YEAR.format(shown)
          ) : (
            <TextButton title="Back to this month" onClick={() => setOffset(0)}>
              {MONTH_YEAR.format(shown)}
            </TextButton>
          )}
        </span>
        <span className="sdk-muted" style={{ display: "flex", gap: "0.6em" }}>
          {offset === 0 && WEEKDAY.format(today)}
          <TextButton title="Previous month" onClick={() => setOffset(offset - 1)}>
            ‹
          </TextButton>
          <TextButton title="Next month" onClick={() => setOffset(offset + 1)}>
            ›
          </TextButton>
        </span>
      </div>
      <div
        className="sdk-fill"
        style={{
          display: "grid",
          gridTemplateColumns: columns,
          gridTemplateRows: `auto repeat(${weeks.length}, 1fr)`,
          columnGap: "2cqw",
          fontSize: "min(6.5cqh, 6cqw)",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {settings.weekNumbers && <span />}
        {weeks[0]!.map((day) => (
          <span
            key={day.getDay()}
            className={isWeekend(day) ? "sdk-faint" : "sdk-muted"}
            style={{ ...cell, fontSize: "0.8em" }}
          >
            {WEEKDAY_LETTER.format(day)}
          </span>
        ))}
        {weeks.flatMap((week) => [
          ...(settings.weekNumbers
            ? [
                <span key={`w${week[0]!.getTime()}`} className="sdk-faint" style={{ ...cell, fontSize: "0.75em" }}>
                  {rowWeek(week)}
                </span>,
              ]
            : []),
          ...week.map((day) => (
            <span key={day.getTime()} style={cell}>
              <DayNumber day={day} today={today} outside={day.getMonth() !== shown.getMonth()} />
            </span>
          )),
        ])}
      </div>
    </div>
  );
}

/** A day number: circled in the accent colour when it's today, dimmed on weekends and outside the month. */
function DayNumber({ day, today, outside = false }: { day: Date; today: Date; outside?: boolean }) {
  const isToday = sameDay(day, today);
  const className = isToday ? undefined : outside ? "sdk-faint" : isWeekend(day) ? "sdk-muted" : undefined;
  return (
    <span
      className={className}
      style={{
        justifySelf: "center",
        minWidth: "1.9em",
        lineHeight: "1.9em",
        textAlign: "center",
        borderRadius: "1em",
        ...(isToday && { background: ACCENT, color: "var(--panel)", fontWeight: 600 }),
      }}
    >
      {day.getDate()}
    </span>
  );
}
