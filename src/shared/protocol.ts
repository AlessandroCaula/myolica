// Types shared by the server and the browser. This is the wire contract:
// change it deliberately and update both sides together.

import type { Duration } from "../sdk/duration";
import type { TextSize } from "./text-size";
import type { CustomTheme, ThemeId } from "./themes";

/** How many cells a grid has, across and down. */
export interface GridCells {
  columns: number;
  rows: number;
}

/** The grid on one screen: as many cells as fit (see `gridFor`), always filling exactly one screen. */
export interface GridConfig extends GridCells {
  /** Gap between panels in px. */
  gap: number;
}

/** What a widget is (its type and settings), independent of where it sits. May appear on several boards. */
export interface WidgetInstance {
  /** Unique per dashboard. Several instances of the same widget type are allowed. */
  id: string;
  /** Widget type = folder name under `widgets/`. */
  type: string;
  /** Overrides the widget's title. */
  title?: string;
  /** Show as a card (title bar + background). Defaults to the widget's own preference. */
  card?: boolean;
  /** How often the widget's server part runs, overriding its own `interval` (never below its `minInterval`). */
  interval?: Duration;
  /** Overrides for the widget's declared settings. */
  settings?: Record<string, unknown>;
}

/** Where a widget sits on one board, in cells. */
export interface Placement {
  /** A `WidgetInstance` id. */
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The arrangement for screens whose grid has this many columns × rows. */
export interface Board extends GridCells {
  widgets: Placement[];
}

/** Choices for the whole dashboard, not one widget (the Settings window). Each one is optional. */
export interface DashboardSettings {
  /** A built-in theme or one of `themes`; `DEFAULT_THEME` when left out (see src/shared/themes.ts). */
  theme?: ThemeId;
  /** The user's own themes. */
  themes?: CustomTheme[];
  /** The size of the text in every widget; `DEFAULT_TEXT_SIZE` when left out (see src/shared/text-size.ts). */
  textSize?: TextSize;
  /** A place for the widgets that need one and have none of their own; see src/shared/location.ts. */
  location?: string;
}

/** The saved dashboard: the widgets once, and one board per screen size. */
export interface DashboardConfig {
  /** The file's format version (see src/server/upgrade.ts). */
  version: number;
  /** Target cell size in px; each screen fits as many as it can (cells stretch a little to fill it). */
  cell: { w: number; h: number };
  /** Gap between panels in px. */
  gap: number;
  settings?: DashboardSettings;
  widgets: WidgetInstance[];
  boards: Board[];
  /**
   * The settings of the last removed widget of each type, by type: the next one added starts with them, so removing
   * a widget and adding it again doesn't lose its sites, places or symbols.
   */
  lastSettings?: Record<string, Record<string, unknown>>;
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
  layoutError: "layout-error",
} as const;

/**
 * An API key's status (`GET /api/keys`, by name), never the key itself: keys don't leave the server. `set`: "env" in
 * `.env` (edited there), "saved" in Myolica's own key file, or "missing"; `refused`: its service turned it down.
 */
export interface KeyStatus {
  set: "env" | "saved" | "missing";
  refused: boolean;
}

/** Why the layout file can't be used (sent instead of the layout until it can); the file is left as it is. */
export interface LayoutError {
  message: string;
  file: string;
}
