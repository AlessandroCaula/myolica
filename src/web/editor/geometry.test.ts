import { describe, expect, test } from "bun:test";
import { cellAt, cellPitch, clamp, resize } from "./geometry";

// A 4×2 grid with a 10 px gap around and between cells of 100 px: 10 + 4 × 110 = 450 px wide, 230 px tall.
const grid = { columns: 4, rows: 2, gap: 10 };
const box = { left: 0, top: 0, width: 450, height: 230 } as DOMRect;

describe("cellAt", () => {
  test("the cell under the pointer", () => {
    expect(cellAt(15, 15, box, grid)).toEqual({ col: 0, row: 0 });
    expect(cellAt(125, 125, box, grid)).toEqual({ col: 1, row: 1 });
    expect(cellAt(440, 20, box, grid)).toEqual({ col: 3, row: 0 });
  });
  test("outside the grid it's the nearest cell, so a drag past the edge stays on the board", () => {
    expect(cellAt(-50, -50, box, grid)).toEqual({ col: 0, row: 0 });
    expect(cellAt(900, 900, box, grid)).toEqual({ col: 3, row: 1 });
  });
  test("works wherever the grid sits on the page", () => {
    expect(cellAt(1125, 525, { ...box, left: 1000, top: 400 } as DOMRect, grid)).toEqual({ col: 1, row: 1 });
  });
});

test("cellPitch: one cell plus one gap", () => {
  expect(cellPitch(box, grid)).toEqual({ x: 110, y: 110 });
});

describe("resize", () => {
  const origin = { x: 1, y: 0, w: 2, h: 1 };
  test("grows and shrinks by whole cells", () => {
    expect(resize(origin, 1, 1, grid)).toEqual({ x: 1, y: 0, w: 3, h: 2 });
    expect(resize(origin, -1, 0, grid)).toEqual({ x: 1, y: 0, w: 1, h: 1 });
  });
  test("never below 1×1 or past the grid's edge", () => {
    expect(resize(origin, -5, -5, grid)).toEqual({ x: 1, y: 0, w: 1, h: 1 });
    expect(resize(origin, 9, 9, grid)).toEqual({ x: 1, y: 0, w: 3, h: 2 });
  });
});

test("clamp", () => {
  expect(clamp(5, 0, 3)).toBe(3);
  expect(clamp(-1, 0, 3)).toBe(0);
  expect(clamp(2, 0, 3)).toBe(2);
});
