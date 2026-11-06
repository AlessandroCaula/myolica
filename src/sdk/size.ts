// Widget layouts, chosen by the grid cells a panel occupies (never by pixels, so the same panel
// always shows the same content — whatever the screen, and whether it's shown as a card or not).
//
// A widget declares named layouts in cells, e.g. { small: 1×1, medium: 2×1, large: 2×2 }. A panel
// shows the largest declared layout that fits inside it (enough columns AND rows). A bigger panel
// keeps that layout and enlarges all of it — text, spacing, icons — by `zoomFor()`.

/** A size in grid cells: `w` columns × `h` rows. */
export interface GridSize {
  w: number;
  h: number;
}

/** A widget's layouts: name → minimum size in cells. */
export type SizeMap = Readonly<Record<string, GridSize>>;

export interface PanelSize<Name extends string = string> {
  /** The layout to show: the largest declared one that fits the panel. */
  name: Name;
  /** The panel's actual size in cells (at least the layout's size). */
  cells: GridSize;
}

/** Ready-made layout sets, so widgets that behave alike also resize alike. */
export const SIZES = {
  /** Number → number + context → full detail. */
  compact: {
    small: { w: 1, h: 1 },
    medium: { w: 2, h: 1 },
    large: { w: 2, h: 2 },
  },
  /** `compact` plus a 1×2 `tall` layout, for widgets that are lists (rows stack down a narrow panel). */
  compactTall: {
    small: { w: 1, h: 1 },
    medium: { w: 2, h: 1 },
    tall: { w: 1, h: 2 },
    large: { w: 2, h: 2 },
  },
  /**
   * `compactTall` plus a one-row `wide` layout from 3×1 (2×1 is `medium`), for widgets with a sequence that reads
   * down a column or across a row (hours). Each fills a longer panel with more of it.
   */
  compactTallWide: {
    small: { w: 1, h: 1 },
    medium: { w: 2, h: 1 },
    tall: { w: 1, h: 2 },
    wide: { w: 3, h: 1 },
    large: { w: 2, h: 2 },
  },
  /**
   * Like `compactTallWide`, but `wide` starts at 4×1: for lists whose 2×1 already shows several items (prices), a
   * 3×1 keeps the 2×1, as a 3×1 side by side would show fewer.
   */
  compactTallRow: {
    small: { w: 1, h: 1 },
    medium: { w: 2, h: 1 },
    tall: { w: 1, h: 2 },
    wide: { w: 4, h: 1 },
    large: { w: 2, h: 2 },
  },
} as const satisfies Record<string, SizeMap>;

/**
 * How much a layout is enlarged to fill a bigger panel: the largest factor at which it still fits
 * both ways (a 2×2 layout in a 3×3 panel → 1.5; in a 4×2 panel → 1, it only gets wider).
 */
export function zoomFor(layout: GridSize, cells: GridSize): number {
  return Math.min(cells.w / layout.w, cells.h / layout.h);
}

/**
 * The layout a panel of `cells` shows: the largest declared size that fits (by area; on a tie the
 * one declared later wins). Undefined when the panel is smaller than every layout.
 */
export function layoutFor<Name extends string>(sizes: Readonly<Record<Name, GridSize>>, cells: GridSize): Name | undefined {
  let best: Name | undefined;
  for (const name of Object.keys(sizes) as Name[]) {
    const size = sizes[name];
    if (size.w > cells.w || size.h > cells.h) continue;
    if (best === undefined || size.w * size.h >= sizes[best].w * sizes[best].h) best = name;
  }
  return best;
}
