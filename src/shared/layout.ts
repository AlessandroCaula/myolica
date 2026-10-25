// Grid rules shared by the server (validating a saved layout) and the editor (moving, resizing and
// placing widgets), so both sides always agree on what a valid layout is.

import type { GridConfig, WidgetInstance } from "./protocol";

/** A widget's position and size, in grid cells. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A widget together with where it sits on the board being shown. */
export type PlacedWidget = WidgetInstance & Rect;

/** What one screen shows: its grid and the widgets on it. Panels, the grid and edit mode work on this. */
export interface Layout {
  grid: GridConfig;
  widgets: PlacedWidget[];
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function insideGrid(rect: Rect, grid: { columns: number; rows: number }): boolean {
  return rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= grid.columns && rect.y + rect.h <= grid.rows;
}

/** Whether `rect` fits in the grid without overlapping any widget except `ignoreId` (the one being moved). */
export function isFree(
  rect: Rect,
  grid: { columns: number; rows: number },
  placed: readonly (Rect & { id: string })[],
  ignoreId?: string,
): boolean {
  return insideGrid(rect, grid) && placed.every((w) => w.id === ignoreId || !overlaps(rect, w));
}

/** The first free spot for a widget of this size, scanning rows top to bottom, left to right. */
export function findFreeSpot(
  size: { w: number; h: number },
  grid: { columns: number; rows: number },
  placed: readonly (Rect & { id: string })[],
): Rect | undefined {
  for (let y = 0; y + size.h <= grid.rows; y++) {
    for (let x = 0; x + size.w <= grid.columns; x++) {
      const rect = { x, y, w: size.w, h: size.h };
      if (isFree(rect, grid, placed)) return rect;
    }
  }
  return undefined;
}
