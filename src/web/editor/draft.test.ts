import { describe, expect, test } from "bun:test";
import type { AnyWidgetDefinition } from "../../sdk";
import type { Layout } from "../../shared/layout";
import { addWidget, moveWidgets, placementFor, rememberedSettings, removeWidget, updateWidget } from "./draft";

const layout: Layout = {
  grid: { columns: 4, rows: 2, gap: 10 },
  widgets: [
    { id: "clock", type: "clock", x: 0, y: 0, w: 2, h: 1 },
    { id: "note", type: "note", x: 2, y: 0, w: 2, h: 2 },
  ],
};
const definition = (sizes: Record<string, { w: number; h: number }>, defaultSize: string) =>
  ({ sizes, defaultSize }) as unknown as AnyWidgetDefinition;

describe("changing the board", () => {
  test("unchanged widgets stay the same objects (their panels don't re-render)", () => {
    const next = updateWidget(layout, "note", { title: "Shopping" });
    expect(next.widgets[1]!.title).toBe("Shopping");
    expect(next.widgets[0]).toBe(layout.widgets[0]!);
  });

  test("moveWidgets takes only positions and sizes", () => {
    const next = moveWidgets(layout, [{ ...layout.widgets[0]!, x: 0, y: 1, title: "ignored" }]);
    expect(next.widgets[0]).toEqual({ id: "clock", type: "clock", x: 0, y: 1, w: 2, h: 1 });
    expect(next.widgets[1]).toBe(layout.widgets[1]!);
  });

  test("removeWidget", () => {
    expect(removeWidget(layout, "clock").widgets.map((w) => w.id)).toEqual(["note"]);
  });
});

describe("addWidget", () => {
  test("ids are unique across every board", () => {
    const spot = { x: 0, y: 1, w: 1, h: 1 };
    expect(addWidget(layout, "clock", spot, []).widgets.at(-1)!.id).toBe("clock-2");
    expect(addWidget(layout, "clock", spot, ["clock-2"]).widgets.at(-1)!.id).toBe("clock-3");
    expect(addWidget(layout, "cpu", spot, []).widgets.at(-1)).toEqual({ id: "cpu", type: "cpu", ...spot });
  });
  test("starts with the settings given", () => {
    const spot = { x: 0, y: 1, w: 1, h: 1 };
    expect(addWidget(layout, "note", spot, [], { text: "hi" }).widgets.at(-1)!.settings).toEqual({ text: "hi" });
  });
});

describe("rememberedSettings", () => {
  const original: Layout = {
    ...layout,
    widgets: layout.widgets.map((w) => (w.id === "note" ? { ...w, settings: { text: "hi" } } : w)),
  };
  test("a widget removed while editing, before the saved ones", () => {
    expect(rememberedSettings(original, removeWidget(original, "note"), "note", { text: "old" })).toEqual({
      text: "hi",
    });
  });
  test("the saved ones when none was removed, or nothing", () => {
    expect(rememberedSettings(original, original, "note", { text: "old" })).toEqual({ text: "old" });
    expect(rememberedSettings(original, original, "clock", undefined)).toBeUndefined();
  });
});

describe("placementFor", () => {
  test("the first free spot at the default layout", () => {
    expect(placementFor(definition({ small: { w: 1, h: 1 }, medium: { w: 2, h: 1 } }, "medium"), layout)).toEqual({
      x: 0,
      y: 1,
      w: 2,
      h: 1,
    });
  });
  test("the smallest layout when the default doesn't fit anywhere", () => {
    expect(placementFor(definition({ small: { w: 1, h: 1 }, large: { w: 2, h: 2 } }, "large"), layout)).toEqual({
      x: 0,
      y: 1,
      w: 1,
      h: 1,
    });
  });
  test("undefined when even the smallest doesn't fit", () => {
    expect(placementFor(definition({ wide: { w: 3, h: 1 } }, "wide"), layout)).toBeUndefined();
  });
});
