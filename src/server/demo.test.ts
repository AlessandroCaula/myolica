import { expect, test } from "bun:test";
import { withDemos } from "./demo";
import type { ServerRegistryEntry } from "./registry";

const entry = (server: object) => ({ definition: { title: "x", sizes: {} }, server }) as unknown as ServerRegistryEntry;

test("a widget with a demo shows it instead of fetching, with the same `now` every run; others are unchanged", async () => {
  const live = entry({ interval: "1m", fetch: () => "live" });
  const sample = entry({ interval: "1m", fetch: () => "live", demo: ({ now }: { now: number }) => ({ now }) });
  const widgets = withDemos({ live, sample }, 1234);
  expect(widgets.live).toBe(live);
  const fetch = widgets.sample!.server!.fetch as (ctx: { settings: unknown }) => unknown;
  expect(fetch({ settings: {} })).toEqual({ now: 1234 });
  expect(fetch({ settings: {} })).toEqual({ now: 1234 });
});
