import { describe, expect, test } from "bun:test";
import { formatConfig } from "./config-file";
import type { DashboardConfig } from "./protocol";

const config: DashboardConfig = {
  version: 1,
  cell: { w: 115, h: 130 },
  gap: 10,
  settings: { theme: "sand" },
  widgets: [
    { id: "clock", type: "clock" },
    { id: "note", type: "note", settings: { text: 'a "quoted"\nline' } },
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
    { columns: 6, rows: 4, widgets: [{ id: "clock", x: 0, y: 0, w: 3, h: 2 }] },
  ],
  lastSettings: { "site-monitor": { sites: "NAS: http://nas.local" } },
};

describe("formatConfig", () => {
  test("reads back as the same layout", () => {
    expect(JSON.parse(formatConfig(config))).toEqual(config);
  });

  test("leaves out settings when there are none", () => {
    const { settings: _, ...plain } = config;
    const text = formatConfig(plain);
    expect(text).not.toContain(`\n  "settings"`);
    expect(JSON.parse(text)).toEqual(plain);
  });

  test("writes one widget and one placement per line", () => {
    const lines = formatConfig(config).split("\n");
    expect(lines[1]).toBe('  "version": 1,');
    expect(lines).toContain('    {"id":"clock","type":"clock"},');
    expect(lines).toContain('      {"id":"note","x":2,"y":0,"w":2,"h":2}');
    expect(lines.at(-1)).toBe(""); // ends with a newline
  });
});
