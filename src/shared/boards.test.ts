import { describe, expect, test } from "bun:test";
import { boardFor, gridFor, withLayout } from "./boards";
import type { DashboardConfig } from "./protocol";

const config: DashboardConfig = {
  version: 1,
  cell: { w: 100, h: 100 },
  gap: 10,
  widgets: [
    { id: "clock", type: "clock" },
    { id: "note", type: "note", settings: { text: "hi" } },
  ],
  boards: [
    {
      columns: 6,
      rows: 4,
      widgets: [
        { id: "clock", x: 0, y: 0, w: 2, h: 1 },
        { id: "note", x: 4, y: 2, w: 2, h: 2 },
      ],
    },
    { columns: 12, rows: 6, widgets: [{ id: "clock", x: 10, y: 0, w: 2, h: 1 }] },
  ],
};

describe("gridFor", () => {
  test("fits as many cells as the screen holds, with the gap around and between them", () => {
    // 6 cells: 10 + 6 × (100 + 10) = 670 px.
    expect(gridFor(670, 450, config)).toEqual({ columns: 6, rows: 4, gap: 10 });
  });
  test("rounds, so cells stretch or shrink a little to fill the screen", () => {
    expect(gridFor(700, 450, config).columns).toBe(6);
    expect(gridFor(730, 450, config).columns).toBe(7);
  });
  test("always has at least one cell", () => {
    expect(gridFor(10, 10, config)).toEqual({ columns: 1, rows: 1, gap: 10 });
  });
});

describe("boardFor", () => {
  test("shows the board saved for this grid, with each widget's settings", () => {
    const layout = boardFor(config, { columns: 6, rows: 4, gap: 10 });
    expect(layout.saved).toBe(true);
    expect(layout.widgets).toEqual([
      { id: "clock", type: "clock", x: 0, y: 0, w: 2, h: 1 },
      { id: "note", type: "note", settings: { text: "hi" }, x: 4, y: 2, w: 2, h: 2 },
    ]);
  });

  test("on another grid, adapts the closest board: what fits stays, the rest moves to a free spot", () => {
    // Closest to 5×4 is the 6×4 board: the clock fits as is, the note (x 4–5) is past the edge and moves.
    const layout = boardFor(config, { columns: 5, rows: 4, gap: 10 });
    expect(layout.saved).toBe(false);
    expect(layout.widgets.map(({ id, x, y }) => [id, x, y])).toEqual([
      ["clock", 0, 0],
      ["note", 2, 0],
    ]);
  });

  test("leaves out widgets that fit nowhere", () => {
    const layout = boardFor(config, { columns: 2, rows: 1, gap: 10 });
    expect(layout.widgets.map((w) => w.id)).toEqual(["clock"]);
  });
});

describe("withLayout", () => {
  test("replaces this grid's board, keeps the others and the order of the widgets", () => {
    const layout = boardFor(config, { columns: 6, rows: 4, gap: 10 });
    const moved = { ...layout, widgets: layout.widgets.map((w) => (w.id === "clock" ? { ...w, x: 1 } : w)) };
    const next = withLayout(config, moved);
    expect(next.boards).toHaveLength(2);
    expect(next.boards.find((b) => b.columns === 6)!.widgets[0]).toEqual({ id: "clock", x: 1, y: 0, w: 2, h: 1 });
    expect(next.widgets.map((w) => w.id)).toEqual(["clock", "note"]);
  });

  test("saves a new grid as a new board, and stores edited settings without positions", () => {
    const layout = boardFor(config, { columns: 8, rows: 5, gap: 10 });
    const edited = {
      ...layout,
      widgets: layout.widgets.map((w) => (w.id === "note" ? { ...w, settings: { text: "bye" } } : w)),
    };
    const next = withLayout(config, edited);
    expect(next.boards.map((b) => `${b.columns}×${b.rows}`)).toEqual(["6×4", "12×6", "8×5"]);
    expect(next.widgets.find((w) => w.id === "note")).toEqual({ id: "note", type: "note", settings: { text: "bye" } });
  });

  test("drops widgets no board shows anymore", () => {
    const layout = boardFor(config, { columns: 6, rows: 4, gap: 10 });
    const next = withLayout(config, { ...layout, widgets: layout.widgets.filter((w) => w.id !== "note") });
    expect(next.widgets.map((w) => w.id)).toEqual(["clock"]);
  });

  test("remembers the settings of a widget no board shows anymore, for the next one of its type", () => {
    const layout = boardFor(config, { columns: 6, rows: 4, gap: 10 });
    const withoutNote = { ...layout, widgets: layout.widgets.filter((w) => w.id !== "note") };
    expect(withLayout(config, withoutNote).lastSettings).toEqual({ note: { text: "hi" } });
    // A widget without settings changes nothing; earlier ones stay.
    const withoutClock = { ...layout, widgets: layout.widgets.filter((w) => w.id !== "clock") };
    const remembered = { ...config, lastSettings: { cpu: { cores: true } } };
    expect(withLayout(remembered, withoutClock).lastSettings).toEqual({ cpu: { cores: true } });
    expect(withLayout(config, layout)).not.toHaveProperty("lastSettings");
    // Nothing kept of them: nothing remembered.
    expect(withLayout(config, withoutNote, () => undefined)).not.toHaveProperty("lastSettings");
  });

  test("adds new widgets at the end", () => {
    const layout = boardFor(config, { columns: 6, rows: 4, gap: 10 });
    const next = withLayout(config, {
      ...layout,
      widgets: [...layout.widgets, { id: "cpu", type: "cpu", x: 0, y: 3, w: 1, h: 1 }],
    });
    expect(next.widgets.map((w) => w.id)).toEqual(["clock", "note", "cpu"]);
  });
});
