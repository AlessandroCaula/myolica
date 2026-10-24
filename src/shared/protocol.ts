// Types shared by the server and the browser. This is the wire contract:
// change it deliberately and update both sides together.

import type { Duration } from "../sdk/duration";

export interface GridConfig {
  /** Number of columns the screen is divided into. */
  columns: number;
  /** Number of rows. The grid always fills exactly one screen (no scrolling). */
  rows: number;
  /** Gap between panels in px. */
  gap: number;
}

export interface WidgetInstance {
  /** Unique per dashboard. Several instances of the same widget type are allowed. */
  id: string;
  /** Widget type = folder name under `widgets/`. */
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Overrides the widget's title. */
  title?: string;
  /** Show as a card (title bar + background). Defaults to the widget's own preference. */
  card?: boolean;
  /** How often the widget's server part runs, overriding its own `interval` (never below its `minInterval`). */
  interval?: Duration;
  /** Overrides for the widget's declared settings. */
  settings?: Record<string, unknown>;
}

export interface DashboardConfig {
  grid: GridConfig;
  widgets: WidgetInstance[];
}

/** One widget instance's latest server result. */
export interface WidgetUpdate {
  id: string;
  /** Present on success. Omitted on error so the client keeps showing the last good data. */
  data?: unknown;
  error?: string;
  updatedAt: number;
}

/** Server-sent event names. */
export const EVENTS = {
  layout: "layout",
  update: "update",
} as const;
