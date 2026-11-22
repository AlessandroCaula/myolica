import { describe, expect, spyOn, test } from "bun:test";
import type { DashboardSettings } from "../shared/protocol";
import type { CustomColors, CustomTheme } from "../shared/themes";
import { validateConfig } from "./config";

const types = new Set(["clock", "note"]);
const valid = {
  version: 1,
  cell: { w: 115, h: 130 },
  gap: 10,
  widgets: [
    { id: "clock", type: "clock" },
    { id: "note", type: "note", settings: { text: "hi" } },
  ],
  boards: [
    {
      columns: 12,
      rows: 6,
      widgets: [
        { id: "clock", x: 0, y: 0, w: 2, h: 1 },
        { id: "note", x: 2, y: 0, w: 2, h: 2 },
      ],
    },
  ],
};
/** The valid layout with some parts replaced. */
const withPart = (part: Record<string, unknown>) => ({ ...valid, ...part });
const board = (widgets: unknown[]) => withPart({ boards: [{ columns: 12, rows: 6, widgets }] });
const theme = (colors: Partial<CustomColors>): CustomTheme => ({
  id: "custom-1",
  name: "Mine",
  colors: {
    bg: "#000000",
    panel: "#111111",
    text: "#ffffff",
    info: "#00aaff",
    ok: "#00ff00",
    warn: "#ffaa00",
    crit: "#ff0000",
    accent: "#ff00ff",
    ...colors,
  },
});

describe("validateConfig", () => {
  test("accepts a valid layout as it is", () => {
    expect(validateConfig(valid, types)).toEqual(valid);
  });

  test("keeps removed widgets' settings by type, leaving out entries that aren't settings", () => {
    const lastSettings = { "site-monitor": { sites: "Home: http://nas.local" }, weather: "Rome", clock: {}, note: [1] };
    expect(validateConfig(withPart({ lastSettings }), types).lastSettings).toEqual({
      "site-monitor": { sites: "Home: http://nas.local" },
    });
    expect(validateConfig(withPart({ lastSettings: "nope" }), types)).not.toHaveProperty("lastSettings");
  });

  test("keeps only the known fields", () => {
    const clean = validateConfig(
      withPart({
        extra: 1,
        widgets: [{ id: "clock", type: "clock", color: "red" }, valid.widgets[1]],
        boards: [
          {
            columns: 12,
            rows: 6,
            note: "x",
            widgets: [{ id: "clock", x: 0, y: 0, w: 2, h: 1, z: 9 }, valid.boards[0]!.widgets[1]],
          },
        ],
      }),
      types,
    );
    expect(clean).toEqual(valid);
  });

  test("drops widgets that no board shows", () => {
    const clean = validateConfig(withPart({ widgets: [...valid.widgets, { id: "spare", type: "clock" }] }), types);
    expect(clean.widgets.map((w) => w.id)).toEqual(["clock", "note"]);
  });

  test("an unknown widget type only warns (its folder may come back)", () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const raw = withPart({
      widgets: [...valid.widgets, { id: "gone", type: "gone" }],
      boards: [{ ...valid.boards[0]!, widgets: [...valid.boards[0]!.widgets, { id: "gone", x: 5, y: 0, w: 1, h: 1 }] }],
    });
    expect(validateConfig(raw, types).widgets).toHaveLength(3);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  test.each([
    ["no cell size", withPart({ cell: undefined }), "`cell`"],
    ["a negative gap", withPart({ gap: -1 }), "`gap`"],
    ["no boards", withPart({ boards: [] }), "`boards`"],
    ["a widget without an id", withPart({ widgets: [{ type: "clock" }] }), "string `id`"],
    ["the same id twice", withPart({ widgets: [valid.widgets[0], valid.widgets[0]] }), "duplicate id"],
    [
      "an interval that isn't a duration",
      withPart({ widgets: [{ ...valid.widgets[0], interval: "often" }, valid.widgets[1]] }),
      "`interval`",
    ],
    [
      "settings that aren't an object",
      withPart({ widgets: [{ ...valid.widgets[0], settings: [1] }, valid.widgets[1]] }),
      "`settings`",
    ],
    ["two boards of the same size", withPart({ boards: [valid.boards[0], valid.boards[0]] }), "duplicate board size"],
    ["a placement of no widget", board([{ id: "ghost", x: 0, y: 0, w: 1, h: 1 }]), "no widget with this id"],
    ["a widget placed twice", board([valid.boards[0]!.widgets[0], valid.boards[0]!.widgets[0]]), "placed twice"],
    ["a widget past the grid's edge", board([{ id: "clock", x: 11, y: 0, w: 2, h: 1 }]), "does not fit"],
    [
      "overlapping widgets",
      board([
        { id: "clock", x: 0, y: 0, w: 2, h: 1 },
        { id: "note", x: 1, y: 0, w: 2, h: 2 },
      ]),
      'overlaps widget "clock"',
    ],
    ["a size of zero", board([{ id: "clock", x: 0, y: 0, w: 0, h: 1 }]), "w/h integers >= 1"],
  ])("refuses %s", (_, raw, message) => {
    expect(() => validateConfig(raw, types)).toThrow(message);
  });
});

describe("validateConfig: dashboard settings", () => {
  test("accepts a built-in theme, or one of the user's own", () => {
    expect(validateConfig(withPart({ settings: { theme: "sand" } }), types).settings).toEqual({ theme: "sand" });
    const own: DashboardSettings = { theme: "custom-1", themes: [theme({})] };
    expect(validateConfig(withPart({ settings: own }), types).settings).toEqual(own);
  });

  test("keeps a text size, and refuses one that doesn't exist", () => {
    expect(validateConfig(withPart({ settings: { textSize: "large" } }), types).settings).toEqual({
      textSize: "large",
    });
    expect(() => validateConfig(withPart({ settings: { textSize: "huge" } }), types)).toThrow("`settings.textSize`");
  });

  test("keeps a location without the spaces around it, leaves out an empty one, refuses a too long one", () => {
    expect(validateConfig(withPart({ settings: { location: " Rome, IT " } }), types).settings).toEqual({
      location: "Rome, IT",
    });
    expect(validateConfig(withPart({ settings: { location: "  " } }), types).settings).toBeUndefined();
    expect(() => validateConfig(withPart({ settings: { location: "x".repeat(101) } }), types)).toThrow(
      "`settings.location`",
    );
    // Measured without the spaces around it.
    expect(validateConfig(withPart({ settings: { location: `${" ".repeat(100)}Rome` } }), types).settings).toEqual({
      location: "Rome",
    });
  });

  test("leaves out empty settings", () => {
    expect(validateConfig(withPart({ settings: {} }), types).settings).toBeUndefined();
  });

  test("a theme that no longer exists is left out, so the default shows", () => {
    expect(validateConfig(withPart({ settings: { theme: "gipapi-dark", textSize: "large" } }), types).settings).toEqual(
      { textSize: "large" },
    );
    expect(
      validateConfig(withPart({ settings: { theme: "custom-7", themes: [theme({})] } }), types).settings?.theme,
    ).toBeUndefined();
  });

  // Theme colours go into the page's styles: only "#rrggbb", never anything that could load something.
  test.each([["url(https://evil.example/x.png)"], ["red"], ["#fff"], ["#12345g"]])(
    "refuses the theme colour %s",
    (color) => {
      expect(() => validateConfig(withPart({ settings: { themes: [theme({ bg: color })] } }), types)).toThrow(
        "`colors`",
      );
    },
  );

  test("refuses own themes with a duplicate id or no name, and keeps only their colours", () => {
    expect(() => validateConfig(withPart({ settings: { themes: [theme({}), theme({})] } }), types)).toThrow(
      "unique `id`",
    );
    expect(() => validateConfig(withPart({ settings: { themes: [{ ...theme({}), name: " " }] } }), types)).toThrow(
      "`name`",
    );
    const extra = { ...theme({}), colors: { ...theme({}).colors, shadow: "#000000" } };
    expect(validateConfig(withPart({ settings: { themes: [extra] } }), types).settings?.themes?.[0]?.colors).toEqual(
      theme({}).colors,
    );
  });
});

describe("the example layouts in config/examples", () => {
  const glob = new Bun.Glob("*.json");
  const examples = [...glob.scanSync(`${import.meta.dir}/../../config/examples`)];
  test.each(examples)("%s is a valid layout of known widgets", async (name) => {
    const { widgets } = await import("./registry");
    const known = new Set(Object.keys(widgets));
    const layout = await Bun.file(`${import.meta.dir}/../../config/examples/${name}`).json();
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(() => validateConfig(layout, known)).not.toThrow();
      expect(warn).not.toHaveBeenCalled(); // no unknown widget type
    } finally {
      warn.mockRestore();
    }
  });
});
