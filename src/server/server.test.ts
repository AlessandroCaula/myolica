// The real server, on a layout file of its own: saving over HTTP, and the checks on every request.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DashboardConfig } from "../shared/protocol";

const layout = {
  cell: { w: 115, h: 130 },
  gap: 10,
  widgets: [{ id: "note", type: "note" }, { id: "todo", type: "todo" }],
  boards: [{ columns: 12, rows: 6, widgets: [{ id: "note", x: 0, y: 0, w: 2, h: 2 }, { id: "todo", x: 2, y: 0, w: 2, h: 2 }] }],
};

let dir: string;
let file: string;
let server: ReturnType<typeof Bun.spawn>;
let base: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "myolica-test-"));
  file = join(dir, "layout.json");
  await Bun.write(file, JSON.stringify(layout));
  // PORT=0: any free port; the server prints which.
  server = Bun.spawn(["bun", join(import.meta.dir, "index.ts")], {
    env: { ...process.env, MYOLICA_CONFIG: file, PORT: "0" },
    stdout: "pipe",
    stderr: "ignore",
  });
  const reader = (server.stdout as ReadableStream<Uint8Array>).getReader();
  let output = "";
  while (!/running at (\S+)/.test(output)) {
    const { value, done } = await reader.read();
    if (done) throw new Error(`The server didn't start: ${output}`);
    output += new TextDecoder().decode(value);
  }
  base = /running at (\S+)/.exec(output)![1]!.replace(/\/$/, "");
});

afterAll(async () => {
  server.kill();
  await rm(dir, { recursive: true, force: true });
});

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

  test("refuses an unknown setting, a wrong type and an unknown widget, changing nothing", async () => {
    const before = await Bun.file(file).text();
    for (const [id, body] of [["note", { colour: "red" }], ["note", { text: 5 }], ["ghost", { text: "x" }]] as const) {
      const response = await patch(id, body);
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: string }).error).toBeString();
    }
    expect(await Bun.file(file).text()).toBe(before);
  });
});

describe("saving the whole layout", () => {
  const put = (body: unknown) =>
    fetch(`${base}/api/config`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  test("saves a valid layout, readable: one widget per line", async () => {
    const moved = { ...layout, boards: [{ ...layout.boards[0]!, widgets: [{ id: "note", x: 5, y: 0, w: 2, h: 2 }, layout.boards[0]!.widgets[1]!] }] };
    expect((await put(moved)).status).toBe(204);
    expect((await saved()).boards[0]!.widgets[0]).toEqual({ id: "note", x: 5, y: 0, w: 2, h: 2 });
    expect(await Bun.file(file).text()).toContain('\n    {"id":"todo","type":"todo"}');
  });

  test("refuses an invalid layout with a readable reason, changing nothing", async () => {
    const before = await Bun.file(file).text();
    const overlapping = { ...layout, boards: [{ ...layout.boards[0]!, widgets: [{ id: "note", x: 0, y: 0, w: 3, h: 2 }, layout.boards[0]!.widgets[1]!] }] };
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
