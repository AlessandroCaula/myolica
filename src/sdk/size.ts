// Panel sizing. Widgets adapt to the pixel size of their panel, not to grid cells:
// the same number of cells is a very different size on a laptop and on a 4K monitor.
// Within a tier content scales fluidly (cqw/cqh units); between tiers widgets show more or less.

export type Tier = "xs" | "s" | "m" | "l";
export type Shape = "wide" | "square" | "tall";

/** Size in grid cells. */
export interface GridSize {
  w: number;
  h: number;
}

export interface PanelSize {
  /** Usable content area in CSS pixels. */
  width: number;
  height: number;
  tier: Tier;
  /** "square" means roughly square: anything between tall and wide. */
  shape: Shape;
  /** Size in grid cells, as set in the layout. */
  cells: GridSize;
}

const TIERS: readonly Tier[] = ["xs", "s", "m", "l"];

/**
 * A tier starts when √(width × height) reaches this many px — so a wide, short panel and a
 * square one with the same space get the same tier. Thresholds are where the content of the
 * next tier starts to fit (checked on a 14" MacBook Pro at 1512×982 and on 1920×1080, 12×6 grid).
 */
const TIER_START = { s: 140, m: 260, l: 440 } as const;
/** Medium and large content puts details beside the main number, which needs width whatever the area. */
const MIN_WIDTH = { m: 340, l: 400 } as const;
/** Below this many px on the short side there is only room for one line: always xs. */
const MIN_SIDE = 80;
const WIDE_FROM = 2.5;
const TALL_UNTIL = 0.6;

function tierFor(width: number, height: number): Tier {
  const scale = Math.sqrt(width * height);
  if (Math.min(width, height) < MIN_SIDE || scale < TIER_START.s) return "xs";
  if (scale >= TIER_START.l && width >= MIN_WIDTH.l) return "l";
  if (scale >= TIER_START.m && width >= MIN_WIDTH.m) return "m";
  return "s";
}

export function measurePanel(width: number, height: number, cells: GridSize): PanelSize {
  const ratio = width / Math.max(1, height);
  const shape: Shape = ratio >= WIDE_FROM ? "wide" : ratio <= TALL_UNTIL ? "tall" : "square";
  return { width, height, tier: tierFor(width, height), shape, cells };
}

/** `atLeast(size.tier, "m")` — true for "m" and "l". */
export function atLeast(tier: Tier, min: Tier): boolean {
  return TIERS.indexOf(tier) >= TIERS.indexOf(min);
}
