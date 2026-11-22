import { describe, expect, test } from "bun:test";
import { CONFIG_VERSION, upgradeConfig } from "./upgrade";

const layout = { cell: { w: 115, h: 130 }, gap: 10, widgets: [], boards: [] };
/** Two made-up format changes: 1 → 2 renames `gap` to `spacing`, 2 → 3 doubles it. */
const steps = [
  ({ gap, ...rest }: Record<string, unknown>) => ({ ...rest, spacing: gap }),
  (older: Record<string, unknown>) => ({ ...older, spacing: (older.spacing as number) * 2 }),
];

describe("upgradeConfig", () => {
  test("a file without a version is version 1, and gets the current one", () => {
    expect(upgradeConfig(layout)).toEqual({ layout: { ...layout, version: CONFIG_VERSION }, from: 1 });
  });

  test("runs every missing step in order", () => {
    const { gap: _, ...rest } = layout;
    expect(upgradeConfig(layout, steps)).toEqual({ layout: { ...rest, spacing: 20, version: 3 }, from: 1 });
    expect(upgradeConfig({ ...rest, spacing: 10, version: 2 }, steps)).toEqual({
      layout: { ...rest, spacing: 20, version: 3 },
      from: 2,
    });
  });

  test("leaves a current layout as it is", () => {
    const current = { ...layout, version: 3 };
    expect(upgradeConfig(current, steps)).toEqual({ layout: current, from: 3 });
  });

  test("refuses a layout from a newer app, and a version that isn't a whole number from 1", () => {
    expect(() => upgradeConfig({ ...layout, version: CONFIG_VERSION + 1 })).toThrow("newer Myolica");
    expect(() => upgradeConfig({ ...layout, version: 0 })).toThrow("whole number");
    expect(() => upgradeConfig({ ...layout, version: "1" })).toThrow("whole number");
  });

  test("leaves anything that isn't a layout to the checks that follow", () => {
    expect(upgradeConfig(null)).toEqual({ layout: null, from: CONFIG_VERSION });
  });
});
