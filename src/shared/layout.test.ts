import { describe, expect, test } from "bun:test";
import { arrange, findFreeSpot, insideGrid, isFree, overlaps } from "./layout";

const grid = { columns: 4, rows: 3 };
const at = (id: string, x: number, y: number, w = 1, h = 1) => ({ id, x, y, w, h });

describe("overlaps", () => {
  test("rects sharing a cell overlap", () => {
    expect(overlaps(at("a", 0, 0, 2, 2), at("b", 1, 1))).toBe(true);
  });
  test("rects that only touch don't", () => {
    expect(overlaps(at("a", 0, 0, 2, 1), at("b", 2, 0))).toBe(false);
    expect(overlaps(at("a", 0, 0, 1, 2), at("b", 0, 2))).toBe(false);
  });
});

describe("insideGrid", () => {
  test("a rect up to the edge is inside", () => {
    expect(insideGrid(at("a", 2, 1, 2, 2), grid)).toBe(true);
  });
  test("a rect past an edge, or at a negative position, is not", () => {
    expect(insideGrid(at("a", 3, 0, 2, 1), grid)).toBe(false);
    expect(insideGrid(at("a", 0, 2, 1, 2), grid)).toBe(false);
    expect(insideGrid(at("a", -1, 0), grid)).toBe(false);
  });
});

describe("isFree", () => {
  const placed = [at("a", 0, 0, 2, 1)];
  test("a spot no widget covers is free", () => {
    expect(isFree(at("x", 2, 0), grid, placed)).toBe(true);
  });
  test("a covered spot is free only for the widget covering it (it's being moved)", () => {
    expect(isFree(at("x", 1, 0), grid, placed)).toBe(false);
    expect(isFree(at("a", 1, 0), grid, placed, "a")).toBe(true);
  });
});

describe("findFreeSpot", () => {
  test("finds the first free spot in reading order", () => {
    const placed = [at("a", 0, 0, 2, 1), at("b", 2, 0, 2, 1)];
    expect(findFreeSpot({ w: 2, h: 1 }, grid, placed)).toEqual({ x: 0, y: 1, w: 2, h: 1 });
  });
  test("is undefined when nothing fits", () => {
    expect(findFreeSpot({ w: 5, h: 1 }, grid, [])).toBeUndefined();
    expect(findFreeSpot({ w: 1, h: 1 }, { columns: 1, rows: 1 }, [at("a", 0, 0)])).toBeUndefined();
  });
});

describe("arrange", () => {
  test("moves a widget to a free spot and leaves the others", () => {
    const board = [at("a", 0, 0), at("b", 3, 2)];
    expect(arrange(board, "a", at("a", 1, 1), grid)).toEqual([at("a", 1, 1), at("b", 3, 2)]);
  });

  test("swaps with a widget of the same size in the way", () => {
    const board = [at("a", 0, 0), at("b", 1, 0)];
    expect(arrange(board, "a", at("a", 1, 0), grid)).toEqual([at("a", 1, 0), at("b", 0, 0)]);
  });

  test("a widget in the way that can't swap goes to the free spot nearest its own place", () => {
    // "a" (1×1) moves from the far right onto "b" (2×1): swapping would put "b" off the grid, and it doesn't fit in
    // the cell "a" left, so it takes the nearest free spot: one step right (a step down is as near; rows come first).
    const board = [at("a", 3, 0), at("b", 0, 0, 2, 1)];
    const result = arrange(board, "a", at("a", 0, 0), grid)!;
    expect(result.find((w) => w.id === "a")).toEqual(at("a", 0, 0));
    expect(result.find((w) => w.id === "b")).toEqual(at("b", 1, 0, 2, 1));
  });

  test("keeps the order of the board and every widget's other fields", () => {
    const board = [
      { ...at("a", 0, 0), type: "clock" },
      { ...at("b", 1, 0), type: "note" },
    ];
    const result = arrange(board, "a", at("a", 1, 0), grid)!;
    expect(result.map((w) => [w.id, w.type])).toEqual([
      ["a", "clock"],
      ["b", "note"],
    ]);
  });

  test("is undefined off the grid, or when a widget in the way fits nowhere", () => {
    expect(arrange([at("a", 0, 0)], "a", at("a", 4, 0), grid)).toBeUndefined();
    const full = [at("a", 0, 0, 2, 1), at("b", 0, 1, 4, 2), at("c", 2, 0, 2, 1)];
    expect(arrange(full, "a", at("a", 0, 1, 2, 1), grid)).toBeUndefined();
  });
});
