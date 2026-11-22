import { expect, test } from "bun:test";
import { clock, IDLE, idle, type Lengths, remaining, running, settle, skip, toggle } from "./timer";

const MIN = 60_000;
const lengths: Lengths = { focus: 25 * MIN, break: 5 * MIN };

test("a new timer has the whole focus left, and starts from there", () => {
  expect(remaining(IDLE, lengths, 0)).toBe(25 * MIN);
  const started = toggle(IDLE, lengths, 1000);
  expect(started).toEqual({ phase: "focus", endsAt: 1000 + 25 * MIN });
  expect(running(started)).toBe(true);
  expect(remaining(started, lengths, 1000 + 10 * MIN)).toBe(15 * MIN);
});

test("pausing keeps what's left; resuming goes on from it", () => {
  const paused = toggle({ phase: "focus", endsAt: 25 * MIN }, lengths, 10 * MIN);
  expect(paused).toEqual({ phase: "focus", left: 15 * MIN });
  expect(running(paused)).toBe(false);
  expect(idle(paused)).toBe(false);
  expect(toggle(paused, lengths, 60 * MIN)).toEqual({ phase: "focus", endsAt: 75 * MIN });
});

test("a shorter length set while paused caps what's left", () => {
  expect(remaining({ phase: "focus", left: 20 * MIN }, { ...lengths, focus: 10 * MIN }, 0)).toBe(10 * MIN);
});

test("a focus that ends starts its break, counted; a break that ends waits", () => {
  const focus = { phase: "focus" as const, endsAt: 25 * MIN };
  expect(settle(focus, lengths, 24 * MIN)).toEqual({ timer: focus, focusEnded: false });
  expect(settle(focus, lengths, 25 * MIN)).toEqual({ timer: { phase: "break", endsAt: 30 * MIN }, focusEnded: true });
  const over = settle({ phase: "break", endsAt: 30 * MIN }, lengths, 31 * MIN);
  expect(over).toEqual({ timer: { phase: "focus", breakEnded: 30 * MIN }, focusEnded: false });
  // Waiting, and saying since when, until the next focus starts.
  expect(idle(over.timer)).toBe(true);
  expect(toggle(over.timer, lengths, 40 * MIN)).toEqual({ phase: "focus", endsAt: 65 * MIN });
});

test("asleep through a focus and its break: the focus counts, and the timer waits", () => {
  const settled = settle({ phase: "focus", endsAt: 25 * MIN }, lengths, 2 * 60 * MIN);
  expect(settled).toEqual({ timer: { phase: "focus", breakEnded: 30 * MIN }, focusEnded: true });
});

test("asleep through part of the break: it goes on from when the focus ended", () => {
  expect(settle({ phase: "focus", endsAt: 25 * MIN }, lengths, 27 * MIN).timer).toEqual({
    phase: "break",
    endsAt: 30 * MIN,
  });
});

test("skip: a focus goes to its break now, a break to a new focus", () => {
  expect(skip({ phase: "focus", endsAt: 25 * MIN }, lengths, 10 * MIN)).toEqual({ phase: "break", endsAt: 15 * MIN });
  expect(skip({ phase: "break", left: MIN }, lengths, 0)).toEqual(IDLE);
});

test("the time left as a clock, rounded up", () => {
  expect(clock(25 * MIN)).toBe("25:00");
  expect(clock(61_500)).toBe("1:02");
  expect(clock(1)).toBe("0:01");
  expect(clock(0)).toBe("0:00");
  expect(clock(90 * MIN)).toBe("1:30:00");
});
