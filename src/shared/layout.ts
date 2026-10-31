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

/**
 * Puts widget `id` at `target` and moves the widgets in the way, biggest first: each shifts back by as much as
 * the widget moved (a swap, keeping their arrangement) when that spot is free, else into the space the widget
 * left, else to the free spot nearest its own place. Returns the new board, or undefined
 * when `target` is off the grid or a widget in the way fits nowhere.
 * The editor passes the board as it was when the drag started, so a widget pushed aside goes back once it's no
 * longer in the way.
 */
export function arrange<T extends Rect & { id: string }>(
  placed: readonly T[],
  id: string,
  target: Rect,
  grid: { columns: number; rows: number },
): T[] | undefined {
  const moving = placed.find((w) => w.id === id);
  if (!moving || !insideGrid(target, grid)) return undefined;
  const inTheWay = placed
    .filter((w) => w.id !== id && overlaps(w, target))
    .sort((a, b) => b.w * b.h - a.w * a.h);
  const moved = new Map<string, T>([[id, { ...moving, ...pick(target) }]]);
  const settled: (Rect & { id: string })[] = placed.filter((w) => w.id !== id && !inTheWay.includes(w));
  settled.push(moved.get(id)!);
  for (const widget of inTheWay) {
    const swapped = { x: widget.x + moving.x - target.x, y: widget.y + moving.y - target.y, w: widget.w, h: widget.h };
    const spot = isFree(swapped, grid, settled) ? swapped : nearestFreeSpot(widget, moving, grid, settled);
    if (!spot) return undefined;
    const next = { ...widget, ...spot };
    moved.set(widget.id, next);
    settled.push(next);
  }
  return placed.map((w) => moved.get(w.id) ?? w);
}

/** A free spot for `widget`'s size: inside `vacated` when one is, else the closest to where the widget was. */
function nearestFreeSpot(
  widget: Rect,
  vacated: Rect,
  grid: { columns: number; rows: number },
  placed: readonly (Rect & { id: string })[],
): Rect | undefined {
  let best: Rect | undefined;
  let bestScore = Infinity;
  for (let y = 0; y + widget.h <= grid.rows; y++) {
    for (let x = 0; x + widget.w <= grid.columns; x++) {
      const rect = { x, y, w: widget.w, h: widget.h };
      if (!isFree(rect, grid, placed)) continue;
      const inside = x >= vacated.x && y >= vacated.y && x + rect.w <= vacated.x + vacated.w && y + rect.h <= vacated.y + vacated.h;
      const score = (inside ? 0 : grid.columns + grid.rows) + Math.abs(x - widget.x) + Math.abs(y - widget.y);
      if (score < bestScore) [best, bestScore] = [rect, score];
    }
  }
  return best;
}

const pick = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h });
