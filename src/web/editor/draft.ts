// Pure operations on the board being edited. Each returns a new layout (state stays immutable),
// and keeps unchanged widgets as the same objects so their memoized panels don't re-render.

import type { AnyWidgetDefinition } from "../../sdk";
import { findFreeSpot, type Layout, type PlacedWidget, type Rect } from "../../shared/layout";

export function updateWidget(layout: Layout, id: string, patch: Partial<PlacedWidget>): Layout {
  return { ...layout, widgets: layout.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) };
}

/** Takes the position and size of each widget from `placed` (an arranged copy of the board); the rest stays. */
export function moveWidgets(layout: Layout, placed: readonly PlacedWidget[]): Layout {
  const rects = new Map(placed.map((w) => [w.id, w]));
  return {
    ...layout,
    widgets: layout.widgets.map((w) => {
      const r = rects.get(w.id);
      return r ? { ...w, x: r.x, y: r.y, w: r.w, h: r.h } : w;
    }),
  };
}

export function removeWidget(layout: Layout, id: string): Layout {
  return { ...layout, widgets: layout.widgets.filter((w) => w.id !== id) };
}

/** Where a new widget would go: the first free spot at its default layout, else at its smallest one. */
export function placementFor(definition: AnyWidgetDefinition, layout: Layout): Rect | undefined {
  const preferred = definition.sizes[definition.defaultSize];
  const smallest = Object.values(definition.sizes).reduce((a, b) => (b.w * b.h < a.w * a.h ? b : a));
  return (
    (preferred && findFreeSpot(preferred, layout.grid, layout.widgets)) ??
    findFreeSpot(smallest, layout.grid, layout.widgets)
  );
}

/**
 * The settings a new widget of `type` starts with: those of one removed from the board while editing (`original` →
 * `layout`, not saved yet), else `saved` (the dashboard's `lastSettings` for the type); undefined for its defaults.
 */
export function rememberedSettings(
  original: Layout,
  layout: Layout,
  type: string,
  saved: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  const onBoard = new Set(layout.widgets.map((w) => w.id));
  return original.widgets.findLast((w) => w.type === type && w.settings && !onBoard.has(w.id))?.settings ?? saved;
}

/**
 * Adds a widget of `type` at `spot`, with an id unique across the whole dashboard ("weather", "weather-2", …):
 * `takenIds` are the ids on other boards, since widgets are shared between boards.
 */
export function addWidget(
  layout: Layout,
  type: string,
  spot: Rect,
  takenIds: Iterable<string>,
  settings?: Record<string, unknown>,
): Layout {
  const taken = new Set([...takenIds, ...layout.widgets.map((w) => w.id)]);
  let id = type;
  for (let n = 2; taken.has(id); n++) id = `${type}-${n}`;
  return { ...layout, widgets: [...layout.widgets, { id, type, ...spot, ...(settings && { settings }) }] };
}
