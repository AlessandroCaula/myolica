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

/** Counts its runs in its state, and returns the count with its setting. */
const counting = {
  definition: { settings: { n: { type: "number", default: 0 } } },
  server: {
    interval: "1h",
    initialState: () => ({ runs: 0 }),
    fetch: ({ state, settings }: { state: { runs: number }; settings: { n?: number } }) => ({
      runs: ++state.runs,
      n: settings.n,
    }),
  },
} as unknown as ServerRegistryEntry;

test("a widget whose settings change runs again at once, keeping its state and, until then, its last data", async () => {
  const updates: WidgetUpdate[] = [];
  const scheduler = new Scheduler({ counting }, (update) => updates.push(update));
  const layout = (n: number) => ({ widgets: [{ id: "c", type: "counting", settings: { n } }] }) as never;
  scheduler.sync(layout(1));
  scheduler.show(new Set(["c"]));
  await until(() => updates.length === 1);
  scheduler.sync(layout(2));
  // A dashboard opening now gets the last data, not nothing.
  expect(scheduler.snapshot().map((u) => u.data)).toEqual([{ runs: 1, n: 1 }]);
  await until(() => updates.length === 2);
  scheduler.show(new Set());
  expect(updates.map((u) => u.data)).toEqual([
    { runs: 1, n: 1 },
    { runs: 2, n: 2 },
  ]);
});

test("the restarted widget's first run waits for the stopped one, so they never share its state at once", async () => {
  const events: string[] = [];
  let finishFirst = () => {};
  // The first run ignores the abort and ends only when told to; the next runs end at once.
  const slow = {
    definition: { settings: {} },
    server: {
      interval: "1h",
      initialState: () => ({ runs: 0 }),
      fetch: async ({ state }: { state: { runs: number } }) => {
        const run = ++state.runs;
        events.push(`start ${run}`);
        if (run === 1) await new Promise<void>((resolve) => (finishFirst = resolve));
        events.push(`end ${run}`);
        return { run };
      },
    },
  } as unknown as ServerRegistryEntry;
  const updates: WidgetUpdate[] = [];
  const scheduler = new Scheduler({ slow }, (update) => updates.push(update));
  const layout = (n: number) => ({ widgets: [{ id: "s", type: "slow", settings: { n } }] }) as never;
  scheduler.sync(layout(1));
  scheduler.show(new Set(["s"]));
  await until(() => events.length === 1);
  scheduler.sync(layout(2)); // stops the first run (which keeps going) and starts the widget again
  await Bun.sleep(30);
  expect(events).toEqual(["start 1"]);
  finishFirst();
  await until(() => updates.length === 1);
  scheduler.show(new Set());
  expect(events).toEqual(["start 1", "end 1", "start 2", "end 2"]);
  // The stopped run's result is dropped; only the new one is sent.
  expect(updates.map((u) => u.data)).toEqual([{ run: 2 }]);
});

/** Starts runs that end only when told to (`finish`), each counted in its state; the first ignores being stopped. */
function heldWidget(timeout = "10s") {
  const events: string[] = [];
  const releases: (() => void)[] = [];
  const entry = {
    definition: { settings: { n: { type: "number", default: 0 } } },
    server: {
      interval: "1h",
      timeout,
      initialState: () => ({ runs: 0 }),
      fetch: async ({ state }: { state: { runs: number } }) => {
        const run = ++state.runs;
        events.push(`start ${run}`);
        if (run === 1) await new Promise<void>((resolve) => releases.push(resolve));
        events.push(`end ${run}`);
        return { run };
      },
    },
  } as unknown as ServerRegistryEntry;
  return { entry, events, finish: () => releases.shift()?.() };
}

test("a dashboard reconnecting while the restarted widget waits for the stopped run doesn't start a second run", async () => {
  const { entry, events, finish } = heldWidget();
  const scheduler = new Scheduler({ held: entry }, () => {});
  const layout = (n: number) => ({ widgets: [{ id: "h", type: "held", settings: { n } }] }) as never;
  scheduler.sync(layout(1));
  scheduler.show(new Set(["h"]));
  await until(() => events.length === 1);
  scheduler.sync(layout(2));
  await Bun.sleep(20); // the new run is queued behind the stopped one
  scheduler.show(new Set()); // the dashboard reloads
  scheduler.show(new Set(["h"]));
  await Bun.sleep(20);
  finish();
  await until(() => events.includes("end 2"));
  await Bun.sleep(50);
  scheduler.show(new Set());
  expect(events).toEqual(["start 1", "end 1", "start 2", "end 2"]);
});

test("a stopped run that never ends holds up the restarted widget only until its time limit", async () => {
  const { entry, events } = heldWidget("100ms");
  const updates: WidgetUpdate[] = [];
  const scheduler = new Scheduler({ held: entry }, (update) => updates.push(update));
  const layout = (n: number) => ({ widgets: [{ id: "h", type: "held", settings: { n } }] }) as never;
  scheduler.sync(layout(1));
  scheduler.show(new Set(["h"]));
  await until(() => events.length === 1);
  scheduler.sync(layout(2)); // the first run is never finished
  await until(() => updates.some((u) => (u.data as { run?: number } | undefined)?.run === 2));
  scheduler.show(new Set());
  expect(events).toEqual(["start 1", "start 2", "end 2"]);
});

/** A widget that always sends the same data, or fails with "Down" while `failing` is set; `runs` counts its runs. */
let failing = false;
let runs = 0;
const steady = {
  definition: { settings: {} },
  server: {
    interval: "1h",
    fetch: async () => {
      await Bun.sleep(5);
      runs++;
      if (failing) throw new Error("Down");
      return { same: true };
    },
  },
} as unknown as ServerRegistryEntry;

test("Refresh now answers when its run ends: done even with unchanged data, or the run's error", async () => {
  const updates: WidgetUpdate[] = [];
  const scheduler = new Scheduler({ steady }, (update) => updates.push(update));
  scheduler.sync({ widgets: [{ id: "s", type: "steady" }] } as never);
  expect(scheduler.refresh("s")).toBe("Not shown on an open dashboard");
  expect(scheduler.refresh("nope")).toBe("Save the layout first");

  scheduler.show(new Set(["s"]));
  await until(() => updates.length === 1);
  // The same data again sends no update, but the refresh still hears when it's done.
  const before = runs;
  expect(await scheduler.refresh("s")).toEqual({ done: true });
  expect(runs).toBe(before + 1);
  expect(updates).toHaveLength(1);
  // A second one right after is refused, with how long to wait.
  expect(scheduler.refresh("s")).toMatch(/^Refreshed just now: try again in \d+ s$/);
  scheduler.show(new Set());
});

test("Refresh now hears a failed run's error, and that a stopped run didn't finish", async () => {
  const started = () => {
    const scheduler = new Scheduler({ steady }, () => {});
    scheduler.sync({ widgets: [{ id: "s", type: "steady" }] } as never);
    scheduler.show(new Set(["s"]));
    return scheduler;
  };
  failing = true;
  try {
    const failed = started();
    expect(await failed.refresh("s")).toEqual({ error: "Down" });
    failed.show(new Set());

    // The dashboard closes while it runs.
    const stopped = started();
    const run = stopped.refresh("s");
    stopped.show(new Set());
    expect(await run).toEqual({ error: "Stopped before it finished" });
  } finally {
    failing = false;
  }
});

test("Refresh now after a dashboard reloads mid-run starts a run, rather than waiting for the stopped one", async () => {
  // Runs take 1 s; its minimum interval is 1 s too, so a key change runs it again right after the first run.
  const { scheduler, updates } = keyedScheduler({ MINE: "k" }, 1000);
  scheduler.show(new Set(["a"]));
  await until(() => updates.length === 1);
  scheduler.rerunUsing("MINE");
  // The page reloads halfway through that second run.
  await Bun.sleep(500);
  scheduler.show(new Set());
  scheduler.show(new Set(["a"]));
  // A new run starts after the stopped one ends: about 1.5 s, not the 21 s a wait for nothing would take.
  const started = Date.now();
  expect(await scheduler.refresh("a")).toEqual({ done: true });
  expect(Date.now() - started).toBeLessThan(3000);
  scheduler.show(new Set());
});

/** A widget whose server part ignores its time limit and never ends. */
const stuck = {
  definition: { settings: {} },
  server: { interval: "1h", timeout: "50ms", fetch: () => new Promise(() => {}) },
} as unknown as ServerRegistryEntry;

test("Refresh now on a widget that never ends still answers: still running, not an error", async () => {
  const scheduler = new Scheduler({ stuck }, () => {});
  scheduler.sync({ widgets: [{ id: "x", type: "stuck" }] } as never);
  scheduler.show(new Set(["x"]));
  expect(await scheduler.refresh("x")).toEqual({ running: true });
  scheduler.show(new Set());
});

test("Two refreshes at the same moment (two dashboards) both join one run", async () => {
  const before = runs;
  const scheduler = new Scheduler({ steady }, () => {});
  scheduler.sync({ widgets: [{ id: "s", type: "steady" }] } as never);
  scheduler.show(new Set(["s"]));
  const [first, second] = [scheduler.refresh("s"), scheduler.refresh("s")];
  expect(await first).toEqual({ done: true });
  expect(await second).toEqual({ done: true });
  expect(runs).toBe(before + 1);
  scheduler.show(new Set());
});
