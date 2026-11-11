import { expect, test } from "bun:test";
import { HISTORY, record, summary } from "./history";

test("keeps the last checks, oldest first", () => {
  let track = record(undefined, 120, 0);
  for (let i = 1; i <= HISTORY; i++) track = record(track, i, 0);
  expect(track.history).toHaveLength(HISTORY);
  expect(track.history[0]).toBe(1);
  expect(track.history.at(-1)).toBe(HISTORY);
});

test("remembers when a site went down, until it's back", () => {
  const up = record(undefined, 100, 1000);
  expect(up.downSince).toBeUndefined();
  const down = record(up, null, 2000);
  expect(down.downSince).toBe(2000);
  expect(record(down, null, 3000).downSince).toBe(2000);
  expect(record(down, 90, 4000).downSince).toBeUndefined();
});

test("returns a new track, never the one it was given", () => {
  const first = record(undefined, 100, 0);
  const second = record(first, 110, 0);
  expect(first.history).toEqual([100]);
  expect(second.history).not.toBe(first.history);
});

test("uptime and average response time while up", () => {
  expect(summary([100, null, 200, 300])).toEqual({ uptime: 0.75, average: 200 });
  expect(summary([null, null])).toEqual({ uptime: 0, average: undefined });
  expect(summary([])).toEqual({ uptime: 1, average: undefined });
});
