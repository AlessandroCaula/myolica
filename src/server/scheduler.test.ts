import { expect, test } from "bun:test";
import type { WidgetUpdate } from "../shared/protocol";
import type { ServerRegistryEntry } from "./registry";
import { Scheduler } from "./scheduler";

/** A widget whose server part never answers: it waits until the run is aborted. */
const silent = {
  definition: { settings: {} },
  server: {
    interval: "1h",
    timeout: "20ms",
    fetch: ({ signal }: { signal: AbortSignal }) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
  },
} as unknown as ServerRegistryEntry;

test("a timeout says the data source didn't answer, not the runtime's message", async () => {
  const update = await new Promise<WidgetUpdate>((resolve) => {
    const scheduler = new Scheduler({ silent }, (first) => {
      scheduler.show(new Set());
      resolve(first);
    });
    scheduler.sync({ widgets: [{ id: "a", type: "silent" }] } as never);
    scheduler.show(new Set(["a"]));
  });
  expect(update.error).toBe("The data source didn't answer within 1 s");
});

/** A widget that sends back which API keys it can read; `delay` makes a run take that long. */
const keyed = (delay = 0) =>
  ({
    definition: { settings: {}, keys: { MINE: { service: "x", purpose: "x", signup: "https://x" } } },
    server: {
      interval: "1h",
      fetch: async ({ secret }: { secret: (name: string) => string | undefined }) => {
        const seen = { mine: secret("MINE"), other: secret("OTHER") };
        await Bun.sleep(delay);
        return seen;
      },
    },
  }) as unknown as ServerRegistryEntry;

/** Resolves once `done()` is true (checked every 10 ms), or fails after `ms`. */
async function until(done: () => boolean, ms = 3_000) {
  for (const start = Date.now(); !done(); await Bun.sleep(10)) {
    if (Date.now() - start > ms) throw new Error("Timed out");
  }
}

/** A scheduler running one keyed widget, with its updates collected. */
function keyedScheduler(keys: Record<string, string>, delay = 0) {
  const updates: WidgetUpdate[] = [];
  const access = { get: (name: string) => keys[name], report: () => {} };
  const scheduler = new Scheduler({ keyed: keyed(delay) }, (update) => updates.push(update), access);
  scheduler.sync({ widgets: [{ id: "a", type: "keyed" }] } as never);
  return { scheduler, updates };
}

test("a widget reads only the API keys it declares", async () => {
  const { scheduler, updates } = keyedScheduler({ MINE: "k1", OTHER: "k2" });
  scheduler.show(new Set(["a"]));
  await until(() => updates.length === 1);
  scheduler.show(new Set());
  expect(updates[0]!.data).toEqual({ mine: "k1", other: undefined });
});

test("a key changed during a run is used right after it, not at the next interval", async () => {
  const keys: Record<string, string> = { MINE: "old" };
  const { scheduler, updates } = keyedScheduler(keys, 30);
  scheduler.show(new Set(["a"]));
  await Bun.sleep(10); // the run has read "old"
  keys.MINE = "new";
  scheduler.rerunUsing("MINE");
  await until(() => updates.length === 2); // after the 1 s minInterval
  scheduler.show(new Set());
  expect(updates.map((u) => (u.data as { mine: string }).mine)).toEqual(["old", "new"]);
});

test("a widget not on screen when its key changed fetches again as soon as it's shown", async () => {
  const keys: Record<string, string> = { MINE: "old" };
  const { scheduler, updates } = keyedScheduler(keys);
  scheduler.show(new Set(["a"]));
  await until(() => updates.length === 1);
  scheduler.show(new Set()); // its data is fresh: shown again, it wouldn't fetch for an hour
  keys.MINE = "new";
  scheduler.rerunUsing("MINE");
  scheduler.show(new Set(["a"]));
  await until(() => updates.length === 2); // as soon as the 1 s minInterval allows
  scheduler.show(new Set());
  expect(updates.map((u) => (u.data as { mine: string }).mine)).toEqual(["old", "new"]);
});

/** A widget that sends back the location it was given. */
const placed = {
  definition: { settings: {} },
  server: { interval: "1h", fetch: ({ location }: { location?: string }) => ({ location }) },
} as unknown as ServerRegistryEntry;

test("widgets get the dashboard's location, and run again when it changes", async () => {
  const updates: WidgetUpdate[] = [];
  const scheduler = new Scheduler({ placed }, (update) => updates.push(update));
  const layout = (location: string) => ({ widgets: [{ id: "p", type: "placed" }], settings: { location } }) as never;
  scheduler.sync(layout("Rome"));
  scheduler.show(new Set(["p"]));
  await until(() => updates.length === 1);
  scheduler.sync(layout("Rome")); // unchanged: no new run
  scheduler.sync(layout("Oslo"));
  await until(() => updates.length === 2);
  scheduler.show(new Set());
  expect(updates.map((u) => u.data)).toEqual([{ location: "Rome" }, { location: "Oslo" }]);
});
