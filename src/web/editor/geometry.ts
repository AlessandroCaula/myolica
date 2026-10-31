// Pointer → grid cell math for dragging and resizing. Mirrors the grid CSS in styles.css:
// the grid has `gap` padding on every side and `gap` between cells.

import type { Rect } from "../../shared/layout";
import type { GridConfig } from "../../shared/protocol";

export interface Cell {
  col: number;
  row: number;
}

/** The cell under a screen point, clamped to the grid. */
export function cellAt(clientX: number, clientY: number, gridBox: DOMRect, grid: GridConfig): Cell {
  const along = (position: number, start: number, length: number, count: number) => {
    const cellSize = (length - grid.gap * (count + 1)) / count;
    const index = Math.floor((position - start - grid.gap) / (cellSize + grid.gap));
    return Math.min(count - 1, Math.max(0, index));
  };
  return {
    col: along(clientX, gridBox.left, gridBox.width, grid.columns),
    row: along(clientY, gridBox.top, gridBox.height, grid.rows),
  };
}

/** Distance in px from one cell's start to the next (cell plus gap), across and down. */
export function cellPitch(gridBox: DOMRect, grid: GridConfig): { x: number; y: number } {
  return {
    x: (gridBox.width - grid.gap) / grid.columns,
    y: (gridBox.height - grid.gap) / grid.rows,
  };
}

/** `origin` grown by (dw, dh) cells, at least 1×1 and within the grid's edges. */
export function resize(origin: Rect, dw: number, dh: number, grid: GridConfig): Rect {
  return {
    ...origin,
    w: clamp(origin.w + dw, 1, grid.columns - origin.x),
    h: clamp(origin.h + dh, 1, grid.rows - origin.y),
  };
}

export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
