// Boards: one saved arrangement per screen size. A screen's grid comes from its size and the target cell
// size (bigger screens get more cells, not bigger ones); the board saved for that grid is shown, or —
// on a screen size not seen before — the closest board, adapted to fit, until it's edited and saved.

import { findFreeSpot, insideGrid, isFree, type Layout, type PlacedWidget } from "./layout";
import type { Board, DashboardConfig, GridCells, GridConfig, Placement } from "./protocol";

/** How many cells fit a `width` × `height` px screen: rounded, so cells stretch or shrink a little to fill it. */
export function gridFor(width: number, height: number, config: Pick<DashboardConfig, "cell" | "gap">): GridConfig {
  // The grid has `gap` padding on every side and `gap` between cells.
  const fit = (length: number, cell: number) => Math.max(1, Math.round((length - config.gap) / (cell + config.gap)));
  return { columns: fit(width, config.cell.w), rows: fit(height, config.cell.h), gap: config.gap };
}

const sameSize = (board: Board, grid: GridCells) => board.columns === grid.columns && board.rows === grid.rows;

/** The board saved for this grid, else the one closest in size (preferring the larger on a tie). */
function closestBoard(boards: readonly Board[], grid: GridConfig): Board | undefined {
  const distance = (b: Board) => Math.abs(b.columns - grid.columns) + Math.abs(b.rows - grid.rows);
  return [...boards].sort((a, b) => distance(a) - distance(b) || b.columns * b.rows - a.columns * a.rows)[0];
}

/**
 * Placements for another grid: widgets that still fit stay where they are; the others move to the first
 * free spot of the same size, in reading order; any that can't fit are left out (until there's room).
 */
function adapt(placements: readonly Placement[], grid: GridConfig): Placement[] {
  const byPosition = [...placements].sort((a, b) => a.y - b.y || a.x - b.x);
  const kept = byPosition.filter((p) => insideGrid(p, grid));
  const placed: Placement[] = [];
  for (const p of kept) if (isFree(p, grid, placed)) placed.push(p);
  for (const p of byPosition) {
    if (placed.some((q) => q.id === p.id)) continue;
    const spot = findFreeSpot(p, grid, placed);
    if (spot) placed.push({ id: p.id, ...spot });
  }
  return placed;
}

/** What a screen with this grid shows, and whether it's a saved board (false: adapted from another). */
export function boardFor(config: DashboardConfig, grid: GridConfig): Layout & { saved: boolean } {
  const exact = config.boards.find((b) => sameSize(b, grid));
  const source = exact ?? closestBoard(config.boards, grid);
  const placements = !source ? [] : exact ? exact.widgets : adapt(source.widgets, grid);
  const instances = new Map(config.widgets.map((w) => [w.id, w]));
  const widgets = placements.flatMap((p): PlacedWidget[] => {
    const instance = instances.get(p.id);
    return instance ? [{ ...instance, x: p.x, y: p.y, w: p.w, h: p.h }] : [];
  });
  return { grid, widgets, saved: Boolean(exact) };
}

/**
 * The config with an edited layout saved as the board for its grid: its widgets' settings are stored
 * (shared by every board they're on), and widgets no board shows anymore are dropped.
 */
export function withLayout(
  config: DashboardConfig,
  layout: Layout,
  /** What of a removed widget's settings to remember (by default all of them); undefined for nothing. */
  remember: (type: string, settings: Record<string, unknown>) => Record<string, unknown> | undefined = (_, settings) =>
    settings,
): DashboardConfig {
  const board: Board = {
    columns: layout.grid.columns,
    rows: layout.grid.rows,
    widgets: layout.widgets.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })),
  };
  const boards = [...config.boards.filter((b) => !sameSize(b, layout.grid)), board];
  const edited = new Map(layout.widgets.map(({ x, y, w, h, ...instance }) => [instance.id, instance]));
  const used = new Set(boards.flatMap((b) => b.widgets.map((p) => p.id)));
  const known = new Set(config.widgets.map((w) => w.id));
  const added = [...edited.values()].filter((w) => !known.has(w.id));
  // Same order as before (new widgets last), so saving doesn't reshuffle the file.
  const all = [...config.widgets.map((w) => edited.get(w.id) ?? w), ...added];
  const widgets = all.filter((w) => used.has(w.id));
  // A widget no board shows anymore leaves its settings for the next one of its type.
  const lastSettings = { ...config.lastSettings };
  for (const w of all) {
    const kept = !used.has(w.id) && w.settings && remember(w.type, w.settings);
    if (kept) lastSettings[w.type] = kept;
  }
  return { ...config, widgets, boards, ...(Object.keys(lastSettings).length > 0 && { lastSettings }) };
}
