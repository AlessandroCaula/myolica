// Pure operations on the layout being edited. Each returns a new config (state stays immutable),
// and keeps unchanged widgets as the same objects so their memoized panels don't re-render.

import type { AnyWidgetDefinition, SettingsSchema } from "../../sdk";
import { findFreeSpot, type Rect } from "../../shared/layout";
import type { DashboardConfig, WidgetInstance } from "../../shared/protocol";

export function updateWidget(config: DashboardConfig, id: string, patch: Partial<WidgetInstance>): DashboardConfig {
  return { ...config, widgets: config.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) };
}

export function removeWidget(config: DashboardConfig, id: string): DashboardConfig {
  return { ...config, widgets: config.widgets.filter((w) => w.id !== id) };
}

/** Where a new widget would go: the first free spot at its default layout, else at its smallest one. */
export function placementFor(definition: AnyWidgetDefinition, config: DashboardConfig): Rect | undefined {
  const preferred = definition.sizes[definition.defaultSize];
  const smallest = Object.values(definition.sizes).reduce((a, b) => (b.w * b.h < a.w * a.h ? b : a));
  return (
    (preferred && findFreeSpot(preferred, config.grid, config.widgets)) ??
    findFreeSpot(smallest, config.grid, config.widgets)
  );
}

/** Adds a widget of `type` at `spot`, with an id that's unique in the layout ("weather", "weather-2", …). */
export function addWidget(config: DashboardConfig, type: string, spot: Rect): DashboardConfig {
  const taken = new Set(config.widgets.map((w) => w.id));
  let id = type;
  for (let n = 2; taken.has(id); n++) id = `${type}-${n}`;
  return { ...config, widgets: [...config.widgets, { id, type, ...spot }] };
}

/**
 * The settings worth storing: only values that differ from the defaults, so the layout file stays short
 * and a widget's improved defaults reach everyone who never changed that setting.
 */
export function settingsOverrides(schema: SettingsSchema, values: Record<string, unknown>): Record<string, unknown> | undefined {
  const overrides = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== schema[key]?.default));
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}
