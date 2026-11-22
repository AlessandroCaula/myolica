import {
  defineSettings,
  defineWidget,
  formatDuration,
  growingSize,
  type InferSettings,
  KeyValue,
  SIZES,
  useNow,
} from "@myolica/sdk";
import type { DaylightData } from "./server";

const settings = defineSettings({
  location: {
    type: "string",
    default: "",
    label: "Location",
    description:
      "A place, with the country when the name is ambiguous; empty for your location (Settings → General). One " +
      'place per widget: add another widget for more. Example: "Rome, IT".',
  },
});

export type DaylightSettings = InferSettings<typeof settings>;

const DAY_S = 86_400;

/** Daylight as "8h 39m"; a polar day as "24h". */
const formatLength = (seconds: number) => (seconds >= DAY_S ? "24h" : seconds === 0 ? "0h" : formatDuration(seconds));

/** The change from yesterday, to the second while it's under a minute or two: "+2m 14s", "−48s". */
function formatDayChange(seconds: number) {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "−" : "±";
  const abs = Math.abs(seconds);
  const minutes = Math.floor(abs / 60);
  return `${sign}${minutes ? `${minutes}m ` : ""}${abs % 60}s`;
}

/** A sun on the horizon with an arrow: up for sunrise, down for sunset. Drawn in the text colour it's given. */
function SunIcon({ rising, size = "1.1em" }: { rising: boolean; size?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      style={{ flex: "none", color: "var(--warn)" }}
      aria-label={rising ? "Sunrise" : "Sunset"}
    >
      <path d="M2 20h20M6 20a6 6 0 0 1 12 0" />
      <path d="M3.5 14.5l1.7 1.2M20.5 14.5l-1.7 1.2" />
      <path d={rising ? "M12 2v6M9 5l3-3 3 3" : "M12 2v6M9 5l3 3 3-3"} />
    </svg>
  );
}

/** The day at the place, 00–24: night, twilight, daylight, and a line for now. */
function DayBar(props: { today: DaylightData["today"]; now: number; position: (time: number) => number }) {
  const { today, now, position } = props;
  const pct = (time: number | undefined, fallback: number) =>
    `${(time === undefined ? fallback : position(time)) * 100}%`;
  // Polar day: all light; polar night: all dark (with twilight around noon when there is some).
  const light = today.length >= DAY_S;
  const [dawn, rise, set, dusk] = [
    pct(today.dawn, light ? 0 : 0.5),
    pct(today.rise, light ? 0 : 0.5),
    pct(today.set, light ? 1 : 0.5),
    pct(today.dusk, light ? 1 : 0.5),
  ];
  const night = "var(--border)";
  const twilight = "color-mix(in srgb, var(--warn) 35%, var(--border))";
  const day = "color-mix(in srgb, var(--warn) 75%, transparent)";
  return (
    <div>
      <div
        style={{
          position: "relative",
          height: 10,
          borderRadius: 3,
          background: `linear-gradient(to right, ${night} ${dawn}, ${twilight} ${dawn} ${rise}, ${day} ${rise} ${set}, ${twilight} ${set} ${dusk}, ${night} ${dusk})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: pct(now, 0),
            top: -3,
            bottom: -3,
            width: 2,
            transform: "translateX(-50%)",
            background: "var(--text)",
          }}
          title="Now"
        />
      </div>
      <div className="sdk-faint sdk-text-xs" style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        {["00", "06", "12", "18", "24"].map((hour) => (
          <span key={hour}>{hour}</span>
        ))}
      </div>
    </div>
  );
}

export default defineWidget<DaylightData>()({
  title: "Daylight",
  description: "Sunrise, sunset and how long the day is.",
  source: "Calculated on this computer (places: Open-Meteo)",
  // small → sunrise, sunset, day length · medium → + the place and the change since yesterday · large → + the day as a bar,
  // twilight, solar noon, time to the next sunrise or sunset, the next solstice
  sizes: SIZES.compact,
  defaultSize: "medium",
  settings,

  Component({ data, size }) {
    // Only the large layout shows anything that moves with the clock.
    const now = useNow(size.name === "large" ? 60_000 : 3_600_000).getTime();
    const { today, timeZone } = data;
    const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
    const at = (ms: number | undefined) => (ms === undefined ? "—" : time.format(ms));
    const change = today.length - data.yesterday;
    // The times and the day's length are the widget's big numbers, bigger in a bigger panel.
    const big = { fontSize: size.name === "large" ? growingSize("xl", 9, 8) : growingSize("lg", 26, 25) };

    const times = (
      <div
        style={{ ...big, display: "grid", gridTemplateColumns: "auto auto", alignItems: "center", gap: "0.2em 0.35em" }}
      >
        <SunIcon rising />
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{at(today.rise)}</span>
        <SunIcon rising={false} />
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{at(today.set)}</span>
      </div>
    );
    const length = (
      <div>
        <div style={{ ...big, fontWeight: 500, whiteSpace: "nowrap" }}>{formatLength(today.length)}</div>
        <div className="sdk-muted sdk-text-xs" style={{ whiteSpace: "nowrap" }}>
          {formatDayChange(change)} vs yesterday
        </div>
      </div>
    );

    if (size.name === "small") {
      return (
        <div className="sdk-col" style={{ justifyContent: "center", gap: 6 }}>
          {times}
          <span className="sdk-muted sdk-text-sm">{formatLength(today.length)} of daylight</span>
        </div>
      );
    }
    const place = <div className="sdk-muted sdk-ellipsis sdk-text-xs">{data.place}</div>;
    if (size.name === "medium") {
      return (
        <div className="sdk-col" style={{ gap: 8 }}>
          {place}
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "space-around", gap: 16 }}>
            {times}
            {length}
          </div>
        </div>
      );
    }

    // Where a time falls in the place's day, 0–1 (its clock, not this computer's).
    const clock = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone });
    const position = (ms: number) => {
      const [hours = 0, minutes = 0] = clock.format(ms).split(":").map(Number);
      return (hours * 60 + minutes) / 1440;
    };
    const next =
      today.rise !== undefined && now < today.rise
        ? (["Sunrise in", today.rise] as const)
        : today.set !== undefined && now < today.set
          ? (["Sunset in", today.set] as const)
          : data.tomorrow.rise !== undefined
            ? (["Sunrise in", data.tomorrow.rise] as const)
            : undefined;
    const solstice = data.solstice;
    const solsticeDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" }).format(
      solstice.date,
    );
    const daysToSolstice = Math.round((solstice.date - data.date) / 86_400_000);
    const items: (readonly [string, string])[] = [
      ...(next ? [[next[0], formatDuration((next[1] - now) / 1000)] as const] : []),
      ["Twilight", `${at(today.dawn)} – ${at(today.dusk)}`],
      ["Solar noon", at(today.noon)],
      // Whether it's the shortest or longest day shows in its length; "Shortest day" wouldn't fit on one line.
      [
        "Solstice",
        `${solsticeDate} · ${formatLength(solstice.length)}${daysToSolstice > 0 ? ` · in ${daysToSolstice} d` : ""}`,
      ],
    ];

    return (
      <div className="sdk-spread" style={{ gap: 12 }}>
        {place}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          {times}
          {length}
        </div>
        <DayBar today={today} now={now} position={position} />
        <div className="sdk-text-sm">
          <KeyValue items={items} />
        </div>
      </div>
    );
  },
});
