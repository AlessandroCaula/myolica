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
