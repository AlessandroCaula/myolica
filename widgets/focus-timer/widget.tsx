import { defineSettings, defineWidget, Meter, SIZES, Stat, type Tone, tip, useNow, useStoredState } from "@myolica/sdk";
import { type ReactNode, useEffect, useRef } from "react";
import { chime, soundOff, soundOn } from "./chime";
import { PauseIcon, PlayIcon, ResetIcon, SkipIcon } from "./icons";
import { clock, IDLE, idle, type Lengths, remaining, running, settle, skip, type Timer, toggle } from "./timer";

const settings = defineSettings({
  name: {
    type: "string",
    default: "",
    label: "Name",
    description:
      'Shown on the widget, to tell timers apart: one per screen, or one per kind of work. Example: "Deep work".',
  },
  focusMinutes: {
    type: "number",
    default: 25,
    min: 1,
    max: 180,
    label: "Focus (minutes)",
    description: "How long each focus lasts.",
  },
  breakMinutes: {
    type: "number",
    default: 5,
    min: 1,
    max: 60,
    label: "Break (minutes)",
    description: "Starts by itself when a focus ends; after it, the timer waits for you.",
  },
  sound: {
    type: "boolean",
    default: false,
    label: "Sound",
    description: "Two short tones when a focus or a break ends.",
  },
});

const TIME = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

/** Focus sessions finished, on one day (`Date.toDateString()`). */
interface Count {
  day: string;
  count: number;
}

/** What the layouts show and can do. */
interface View {
  timer: Timer;
  left: number;
  /** How far the phase is, 0–1. */
  done: number;
  tone: Tone;
  /** "Focus", "Break", "Paused", "Break over". */
  state: string;
  /** What comes next: "Break at 14:35", "Back at 14:40"; or since when the break is over. */
  next: string;
  finished: number;
  toggle: () => void;
  skip: () => void;
  reset: () => void;
}

/**
 * The timer in words and colour. A break that ended by itself says so until the next focus starts: otherwise the
 * waiting timer would look like one that never ran.
 */
function describe(timer: Timer, focusMinutes: number, breakMinutes: number): Pick<View, "state" | "tone" | "next"> {
  if (timer.breakEnded !== undefined)
    return { state: "Break over", tone: "warn", next: `Since ${TIME.format(timer.breakEnded)}` };
  if (timer.endsAt === undefined) {
    return {
      state: idle(timer) ? "Focus" : "Paused",
      tone: "muted",
      next: `${focusMinutes} min focus · ${breakMinutes} min break`,
    };
  }
  const at = TIME.format(timer.endsAt);
  return timer.phase === "focus"
    ? { state: "Focus", tone: "info", next: `Break at ${at}` }
    : { state: "Break", tone: "ok", next: `Back at ${at}` };
}

/**
 * A button that is only an icon. Its name shows at once on hover (the page's tooltip, not a `title`, which waits a
 * second): with no text, the name is the only way to tell what it does.
 */
function IconButton({ name, onClick, children }: { name: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="sdk-text-button"
      aria-label={name}
      onClick={onClick}
      {...tip(name)}
      style={{ display: "flex" }}
    >
      {children}
    </button>
  );
}

/**
 * Start or pause, skip, reset, as icons. `between` is the 1×1's version: that text between the first and reset,
 * closer together, and no skip.
 */
function Controls({ view, between }: { view: View; between?: string }) {
  const started = !idle(view.timer);
  const isRunning = running(view.timer);
  return (
    // The gap grows with the icons (em): wider apart where they're bigger.
    <div style={{ display: "flex", alignItems: "center", gap: between === undefined ? "0.7em" : 6 }}>
      <IconButton name={isRunning ? "Pause" : started ? "Resume" : "Start"} onClick={view.toggle}>
        {isRunning ? <PauseIcon /> : <PlayIcon />}
      </IconButton>
      {between}
      {started && between === undefined && (
        <IconButton name={view.timer.phase === "focus" ? "Skip to the break" : "End the break"} onClick={view.skip}>
          <SkipIcon />
        </IconButton>
      )}
      {started && (
        <IconButton name="Reset to a new focus" onClick={view.reset}>
          <ResetIcon />
        </IconButton>
      )}
    </div>
  );
}

export default defineWidget()({
  title: "Focus timer",
  description: "Focus and break periods, started with a click (Pomodoro).",
  sizes: SIZES.compact,
  defaultSize: "medium",
  settings,

  // small: the time, the state between play/pause and reset · medium: + progress, skip, what comes next or sessions
  // today · large: the same, bigger, with the name and the buttons in the middle
  Component({ settings, size }) {
    const lengths: Lengths = { focus: settings.focusMinutes * 60_000, break: settings.breakMinutes * 60_000 };
    // Each screen has its own timer: remembered in this browser, so a reload doesn't lose it.
    const [timer, setTimer] = useStoredState<Timer>("timer", IDLE);
    const [count, setCount] = useStoredState<Count>("count", { day: "", count: 0 });
    // Every second only while running; hourly otherwise, so "today" turns over at midnight.
    const now = useNow(running(timer) ? 1000 : 3_600_000).getTime();
    const day = new Date(now).toDateString();
    // Who this timer is to the sound (one page can show several timers).
    const self = useRef({}).current;
    useEffect(() => () => soundOff(self), [self]);

    const settled = settle(timer, lengths, now);
    useEffect(() => {
      if (settled.timer === timer) return;
      setTimer(settled.timer);
      if (settled.focusEnded) setCount({ day, count: (count.day === day ? count.count : 0) + 1 });
      // Only for a phase that just ended, not one that ended while the computer slept.
      if (settings.sound && timer.endsAt !== undefined && now - timer.endsAt < 5_000) chime();
      if (!running(settled.timer)) soundOff(self);
    });

    const act = (change: (timer: Timer, lengths: Lengths, now: number) => Timer) => () => {
      const next = change(timer, lengths, Date.now());
      if (settings.sound && running(next)) soundOn(self);
      else soundOff(self);
      setTimer(next);
    };

    const left = remaining(timer, lengths, now);
    const view: View = {
      timer,
      left,
      done: 1 - left / lengths[timer.phase],
      ...describe(timer, settings.focusMinutes, settings.breakMinutes),
      finished: count.day === day ? count.count : 0,
      toggle: act(toggle),
      skip: act(skip),
      reset: act(() => IDLE),
    };
    return <Layout view={view} name={settings.name} size={size.name} />;
  },
});

function Layout({ view, name, size }: { view: View; name: string; size: "small" | "medium" | "large" }) {
  const label = name ? `${view.state} · ${name}` : view.state;
  const finished = view.finished ? `${view.finished} today` : "";

  if (size === "small") {
    // The buttons a size up from a label: they're what you click.
    const controls = (
      <span className="sdk-text-base">
        <Controls view={view} between={view.state} />
      </span>
    );
    return <Stat fill value={clock(view.left)} tone={view.tone} label={controls} />;
  }

  const time = <Stat value={clock(view.left)} tone={view.tone} label={size === "medium" ? label : view.next} />;
  const progress = <Meter value={view.done} tone={view.tone} />;

  if (size === "medium") {
    return (
      <div className="sdk-col" style={{ justifyContent: "center", gap: 8 }}>
        {/* The time and its state, the buttons alone on the right; what comes next under the bar. */}
        <div className="sdk-row" style={{ alignItems: "center", gap: 12 }}>
          {time}
          <div className="sdk-text-lg" style={{ flex: "none" }}>
            <Controls view={view} />
          </div>
        </div>
        {progress}
        <span className="sdk-muted sdk-text-sm sdk-ellipsis">{finished || view.next}</span>
      </div>
    );
  }

  return (
    <div className="sdk-col" style={{ justifyContent: "center", gap: 16 }}>
      <span className="sdk-text-lg" style={{ fontWeight: 500 }}>
        {label}
      </span>
      {time}
      {progress}
      {/* The buttons in the middle, sessions today at the right. */}
      <div
        className="sdk-text-xl"
        style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 12, marginTop: 8 }}
      >
        <span />
        <Controls view={view} />
        <span className="sdk-muted sdk-text-sm" style={{ justifySelf: "end" }}>
          {finished}
        </span>
      </div>
    </div>
  );
}
