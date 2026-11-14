// API keys over HTTP, on the real server: they're saved apart from the layout, only this user can read them, and they
// never come back to the page, whether asked for directly or as part of anything else the page receives. Checked on
// FOOTBALL_DATA_KEY; the other keys widgets declare are listed too.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { startServer, type TestServer } from "./test-server";

const KEY = "test-key-7f3a9c";
const MISSING = { set: "missing", refused: false };
const layout = {
  cell: { w: 115, h: 130 },
  gap: 10,
  widgets: [{ id: "football", type: "football" }],
  boards: [{ columns: 12, rows: 6, widgets: [{ id: "football", x: 0, y: 0, w: 2, h: 2 }] }],
};

let server: TestServer;
beforeAll(async () => {
  server = await startServer(JSON.stringify(layout));
});
afterAll(() => server.stop());

const states = async () => (await fetch(`${server.base}/api/keys`)).json();
const put = (name: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${server.base}/api/keys/${name}`, {
    method: "PUT",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
/** The first part of the event stream: what a dashboard gets when it connects. */
async function greeting(): Promise<string> {
  const response = await fetch(`${server.base}/api/events`);
  const reader = response.body!.getReader();
  const { value } = await reader.read();
  await reader.cancel();
  return new TextDecoder().decode(value);
}

describe("saving a key", () => {
  test("says which keys widgets use, and that they're not set", async () => {
    // Every key some widget declares, not only the layout's: each as a status, never a value.
    const all = await states();
    expect(all).toMatchObject({ FOOTBALL_DATA_KEY: MISSING });
    for (const status of Object.values(all)) expect(Object.keys(status as object).sort()).toEqual(["refused", "set"]);
  });

  test("saves it apart from the layout, in a file only this user can read", async () => {
    expect((await put("FOOTBALL_DATA_KEY", { value: ` ${KEY} ` })).status).toBe(204);
    expect(await states()).toMatchObject({ FOOTBALL_DATA_KEY: { set: "saved", refused: false } });
    const file = join(dirname(server.file), "secrets.json");
    expect(await Bun.file(file).json()).toEqual({ FOOTBALL_DATA_KEY: KEY });
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await Bun.file(server.file).text()).not.toContain(KEY);
  });

  test("never sends it to the page", async () => {
    expect(JSON.stringify(await states())).not.toContain(KEY);
    expect(await greeting()).not.toContain(KEY);
  });

  test("removes it", async () => {
    expect((await put("FOOTBALL_DATA_KEY", { value: null })).status).toBe(204);
    expect(await states()).toMatchObject({ FOOTBALL_DATA_KEY: MISSING });
  });
});

describe("refused, changing nothing", () => {
  test("a write from another site, or not as JSON", async () => {
    expect((await put("FOOTBALL_DATA_KEY", { value: KEY }, { origin: "https://evil.example" })).status).toBe(403);
    const plain = await fetch(`${server.base}/api/keys/FOOTBALL_DATA_KEY`, { method: "PUT", body: KEY });
    expect(plain.status).toBe(415);
    expect(await states()).toMatchObject({ FOOTBALL_DATA_KEY: MISSING });
  });

  test("a request addressed to another name (DNS rebinding)", async () => {
    expect((await fetch(`${server.base}/api/keys`, { headers: { host: "evil.example" } })).status).toBe(403);
  });

  test("a key no widget uses, or a value that isn't a key", async () => {
    expect((await put("PATH", { value: "x" })).status).toBe(404);
    expect((await put("FOOTBALL_DATA_KEY", { value: "two words" })).status).toBe(400);
    expect((await put("FOOTBALL_DATA_KEY", { value: 42 })).status).toBe(400);
    expect(await states()).toMatchObject({ FOOTBALL_DATA_KEY: MISSING });
  });
});
