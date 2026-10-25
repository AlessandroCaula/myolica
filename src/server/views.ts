// What each open dashboard shows, so the scheduler runs only those widgets. A dashboard says so when it
// connects to the event stream: its window size (`?screen=1512x860`, turned into a grid with the same
// `gridFor()` the page uses) or a forced grid (`?grid=12x6`). A connection that says neither (e.g. curl)
// counts as showing every widget.

import { gridFor, layoutFor } from "../shared/boards";
import type { DashboardConfig } from "../shared/protocol";

export type View = { screen: { width: number; height: number } } | { grid: { columns: number; rows: number } } | "all";

/** "1512x860" → [1512, 860]; undefined unless both are sensible positive integers. */
function pair(value: string | null): [number, number] | undefined {
  const match = /^(\d{1,5})x(\d{1,5})$/.exec(value ?? "");
  const [a, b] = match ? [Number(match[1]), Number(match[2])] : [0, 0];
  return a > 0 && b > 0 ? [a, b] : undefined;
}

export function viewOf(url: URL): View {
  const grid = pair(url.searchParams.get("grid"));
  if (grid) return { grid: { columns: grid[0], rows: grid[1] } };
  const screen = pair(url.searchParams.get("screen"));
  if (screen) return { screen: { width: screen[0], height: screen[1] } };
  return "all";
}

/** Ids of the widgets shown by at least one of these views. */
export function shownWidgets(config: DashboardConfig, views: readonly View[]): Set<string> {
  if (views.includes("all")) return new Set(config.widgets.map((w) => w.id));
  const ids = new Set<string>();
  for (const view of views) {
    if (view === "all") continue;
    const grid =
      "grid" in view ? { ...view.grid, gap: config.gap } : gridFor(view.screen.width, view.screen.height, config);
    for (const widget of layoutFor(config, grid).widgets) ids.add(widget.id);
  }
  return ids;
}
