// The real server, on a layout file of its own: saving over HTTP, and the checks on every request.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { DashboardConfig } from "../shared/protocol";
import { startServer, type TestServer } from "./test-server";

const layout = {
  cell: { w: 115, h: 130 },
  gap: 10,
  widgets: [
    { id: "note", type: "note" },
    { id: "todo", type: "todo" },
  ],
  boards: [
    {
      columns: 12,
      rows: 6,
      widgets: [
        { id: "note", x: 0, y: 0, w: 2, h: 2 },
        { id: "todo", x: 2, y: 0, w: 2, h: 2 },
      ],
    },
  ],
};

let server: TestServer;
let base: string;
let file: string;

beforeAll(async () => {
  server = await startServer(JSON.stringify(layout));
  ({ base, file } = server);
});

afterAll(() => server.stop());

const patch = (id: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/widgets/${id}/settings`, {
    method: "PATCH",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const saved = async () => (await Bun.file(file).json()) as DashboardConfig;
const settingsOf = async (id: string) => (await saved()).widgets.find((w) => w.id === id)?.settings;

describe("saving a widget's settings", () => {
  test("saves the setting in the layout file", async () => {
    expect((await patch("note", { text: "hello" })).status).toBe(204);
    expect(await settingsOf("note")).toEqual({ text: "hello" });
  });

  test("two saves in a row both stay (the second doesn't undo the first)", async () => {
    await patch("note", { text: "first" });
    await patch("todo", { tasks: "[ ] second" });
    expect(await settingsOf("note")).toEqual({ text: "first" });
    expect(await settingsOf("todo")).toEqual({ tasks: "[ ] second" });
  });

  test("saves arriving at the same moment all stay (none is lost or overwritten)", async () => {
    // A note typed on one screen while a to-do is ticked on another, many times over.
    const saves = Array.from({ length: 10 }, (_, i) =>
      i % 2 ? patch("todo", { tasks: `[ ] ${i}` }) : patch("note", { text: `${i}` }),
    );
    expect((await Promise.all(saves)).map((r) => r.status)).toEqual(Array(10).fill(204));
    expect(await settingsOf("note")).toEqual({ text: "8" });
    expect(await settingsOf("todo")).toEqual({ tasks: "[ ] 9" });
  });

  test("refuses a body that isn't JSON", async () => {
    const response = await fetch(`${base}/api/widgets/note/settings`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: "{oops",
    });
    expect(response.status).toBe(400);
  });

  test("refuses an unknown setting, a wrong type and an unknown widget, changing nothing", async () => {
    const before = await Bun.file(file).text();
    for (const [id, body] of [
      ["note", { colour: "red" }],
      ["note", { text: 5 }],
      ["ghost", { text: "x" }],
    ] as const) {
      const response = await patch(id, body);
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: string }).error).toBeString();
    }
    expect(await Bun.file(file).text()).toBe(before);
  });
});

describe("saving the whole layout", () => {
  const put = (body: unknown) =>
    fetch(`${base}/api/config`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  test("saves a valid layout, readable: one widget per line", async () => {
    const moved = {
      ...layout,
      boards: [
        { ...layout.boards[0]!, widgets: [{ id: "note", x: 5, y: 0, w: 2, h: 2 }, layout.boards[0]!.widgets[1]!] },
      ],
    };
    expect((await put(moved)).status).toBe(204);
    expect((await saved()).boards[0]!.widgets[0]).toEqual({ id: "note", x: 5, y: 0, w: 2, h: 2 });
    expect(await Bun.file(file).text()).toContain('\n    {"id":"todo","type":"todo"}');
  });

  test("refuses an invalid layout with a readable reason, changing nothing", async () => {
    const before = await Bun.file(file).text();
    const overlapping = {
      ...layout,
      boards: [
        { ...layout.boards[0]!, widgets: [{ id: "note", x: 0, y: 0, w: 3, h: 2 }, layout.boards[0]!.widgets[1]!] },
      ],
    };
    const response = await put(overlapping);
    expect(response.status).toBe(400);
    expect(((await response.json()) as { error: string }).error).toContain("overlaps");
    expect(await Bun.file(file).text()).toBe(before);
  });
});

describe("requests the server refuses", () => {
  test("a write from another site", async () => {
    expect((await patch("note", { text: "x" }, { origin: "https://evil.example" })).status).toBe(403);
  });

  test("any /api request addressed to another name (DNS rebinding)", async () => {
    const response = await fetch(`${base}/api/events`, { headers: { host: "evil.example" } });
    expect(response.status).toBe(403);
  });

  test("an image that no widget handed out", async () => {
    expect((await fetch(`${base}/api/images/abc`)).status).toBe(404);
  });
});
