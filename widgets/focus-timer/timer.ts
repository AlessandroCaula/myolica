// The timer's rules, apart from the UI: what's left, starting and pausing, and what happens when a phase ends.
// The timer keeps the time its phase ends, never a countdown, so a reload or a sleeping computer doesn't stop it.

export type Phase = "focus" | "break";

export interface Timer {
  phase: Phase;
  /** While running: when the phase ends (ms since 1970). */
  endsAt?: number;
  /** While paused: the ms left. Neither this nor `endsAt`: not started, the whole phase is left. */
  left?: number;
  /** Waiting after a break that ended by itself: when it ended. Shown until the next focus starts. */
  breakEnded?: number;
}

/** Each phase's length, in ms. */
export type Lengths = Record<Phase, number>;

/** A fresh focus, not started. */
export const IDLE: Timer = { phase: "focus" };

export const running = (timer: Timer) => timer.endsAt !== undefined;

/** A focus that hasn't started, fresh or after a break (the timer is read back from storage, so never `IDLE` itself). */
export const idle = (timer: Timer) => timer.phase === "focus" && timer.endsAt === undefined && timer.left === undefined;

export function remaining(timer: Timer, lengths: Lengths, now: number): number {
  if (timer.endsAt !== undefined) return Math.max(0, timer.endsAt - now);
  return Math.min(timer.left ?? lengths[timer.phase], lengths[timer.phase]);
}

/** Start or resume; pause when running. */
export function toggle(timer: Timer, lengths: Lengths, now: number): Timer {
  if (running(timer)) return { phase: timer.phase, left: remaining(timer, lengths, now) };
  return { phase: timer.phase, endsAt: now + remaining(timer, lengths, now) };
}

/** The next phase now: a focus skipped starts its break, a break skipped waits for the next focus. */
export function skip(timer: Timer, lengths: Lengths, now: number): Timer {
  return timer.phase === "focus" ? { phase: "break", endsAt: now + lengths.break } : IDLE;
}

/**
 * The timer once the phases that ended by `now` are over: a focus that ended starts its break (from when the focus
 * ended, so a computer asleep through both lands right), a break that ended waits for the next focus, saying so.
 * `focusEnded`: whether a focus ended, to count it.
 */
export function settle(timer: Timer, lengths: Lengths, now: number): { timer: Timer; focusEnded: boolean } {
  if (timer.endsAt === undefined || timer.endsAt > now) return { timer, focusEnded: false };
  if (timer.phase === "break") return { timer: { phase: "focus", breakEnded: timer.endsAt }, focusEnded: false };
  const breakEnds = timer.endsAt + lengths.break;
  return {
    timer: breakEnds > now ? { phase: "break", endsAt: breakEnds } : { phase: "focus", breakEnded: breakEnds },
    focusEnded: true,
  };
}

/** "24:13", or "1:05:00" from an hour on. Rounded up, so it reads "0:00" only when the phase is over. */
export function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
