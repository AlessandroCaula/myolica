// The server on a layout file it can't use: it starts anyway, tells dashboards why, changes nothing, and recovers
// by itself once the file is fixed.

import { afterAll, beforeAll, expect, test } from "bun:test";
import { type DashboardConfig, EVENTS, type LayoutError } from "../shared/protocol";
import { startServer, type TestServer } from "./test-server";

const BROKEN = '{ "cell": { "w": 115, "h": 130 },'; // cut off: not valid JSON
const VALID = {
  cell: { w: 115, h: 130 },
  gap: 10,
  widgets: [{ id: "note", type: "note" }],
  boards: [{ columns: 12, rows: 6, widgets: [{ id: "note", x: 0, y: 0, w: 2, h: 2 }] }],
};

let server: TestServer;
let events: ReadableStreamDefaultReader<Uint8Array>;
let received = "";

beforeAll(async () => {
  server = await startServer(BROKEN);
  const response = await fetch(`${server.base}/api/events`);
  events = response.body!.getReader();
});

afterAll(async () => {
  await events.cancel();
  await server.stop();
});

/** Reads the event stream until an event of this name arrives; returns its data. */
async function next(name: string): Promise<unknown> {
  for (;;) {
    const match = new RegExp(`event: ${name}\\ndata: (.*)\\n\\n`).exec(received);
    if (match) {
      received = received.slice(match.index + match[0].length);
      return JSON.parse(match[1]!);
    }
    const { value, done } = await events.read();
    if (done) throw new Error(`The stream ended before "${name}"`);
    received += new TextDecoder().decode(value);
  }
}

test("starts anyway and tells the dashboard why, naming the file", async () => {
  const error = (await next(EVENTS.layoutError)) as LayoutError;
  expect(error.message).toBeString();
  expect(error.file).toBe(server.file);
});

test("saves nothing while the file can't be read, and leaves it as it is", async () => {
  const response = await fetch(`${server.base}/api/config`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(VALID),
  });
  expect(response.status).toBe(409);
  expect(await Bun.file(server.file).text()).toBe(BROKEN);
});

test("shows the dashboard by itself once the file is fixed", async () => {
  await Bun.write(server.file, JSON.stringify(VALID));
  const layout = (await next(EVENTS.layout)) as DashboardConfig;
  expect(layout.widgets.map((w) => w.id)).toEqual(["note"]);
});
