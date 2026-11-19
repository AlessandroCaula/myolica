// Demo mode (`MYOLICA_DEMO=1`), for the README's pictures only (`bun run readme`): each widget with a `demo` shows it
// instead of fetching. Done here, once, on the widget list the server starts with, so the scheduler (and the app,
// which never sets the variable) knows nothing about it.

import type { ServerRegistryEntry } from "./registry";

/**
 * The widgets, with `fetch` replaced by `demo` where there is one. Every demo gets the same `now` (when demo mode
 * started), so its data is the same on each run and, like real data that didn't change, isn't sent again.
 */
export function withDemos(
  widgets: Readonly<Record<string, ServerRegistryEntry>>,
  now: number,
): Record<string, ServerRegistryEntry> {
  return Object.fromEntries(
    Object.entries(widgets).map(([type, entry]) => {
      const demo = entry.server?.demo;
      if (!entry.server || !demo) return [type, entry];
      return [type, { ...entry, server: { ...entry.server, fetch: ({ settings }) => demo({ settings, now }) } }];
    }),
  );
}
