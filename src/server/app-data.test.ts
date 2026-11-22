// The server as Myolica.app runs it: everything the user owns (layout, API keys) in the app's data folder, and the
// page from inside the app, so nothing depends on the project folder.

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import DEFAULT_LAYOUT from "../../config/default.json";
import { startLikeApp, type TestServer } from "./test-server";

const PAGE = "<!doctype html><title>the app's page</title>";

let page: string;
let server: TestServer;
beforeAll(async () => {
  page = await mkdtemp(join(tmpdir(), "myolica-page-"));
  await Bun.write(join(page, "index.html"), PAGE);
  server = await startLikeApp(page);
});
afterAll(async () => {
  await server.stop();
  await rm(page, { recursive: true });
});

test("a first start writes the default layout into the empty data folder", async () => {
  expect(await Bun.file(server.file).json()).toEqual(DEFAULT_LAYOUT);
  expect(await readdir(dirname(server.file))).toEqual(["dashboard.json"]);
});

test("serves the page from inside the app", async () => {
  expect(await (await fetch(`${server.base}/`)).text()).toBe(PAGE);
});

test("keeps entered API keys in the data folder", async () => {
  const saved = await fetch(`${server.base}/api/keys/FOOTBALL_DATA_KEY`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ value: "test-key-7f3a9c" }),
  });
  expect(saved.status).toBe(204);
  expect(await Bun.file(join(dirname(server.file), "secrets.json")).json()).toEqual({
    FOOTBALL_DATA_KEY: "test-key-7f3a9c",
  });
});
