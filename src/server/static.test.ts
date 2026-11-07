import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { staticRoutes } from "./static";

let dir: string;
let routes: Awaited<ReturnType<typeof staticRoutes>>;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "myolica-dist-"));
  await Bun.write(join(dir, "index.html"), "<!doctype html>");
  await Bun.write(join(dir, "chunk-old.js"), "1");
  routes = await staticRoutes(dir);
});
afterAll(() => rm(dir, { recursive: true }));

/** The status of `path` through the routes, as the server would answer it. */
const status = async (path: string) => {
  const request = new Request(`http://127.0.0.1${path}`);
  return (await (path === "/" ? routes["/"]! : routes["/:name"]!)(request)).status;
};

test("serves the page and its files, with the page's security policy", async () => {
  expect(await status("/")).toBe(200);
  expect(await status("/chunk-old.js")).toBe(200);
  const page = await routes["/"]!(new Request("http://127.0.0.1/"));
  expect(page.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
});

test("finds files written after the start (a rebuild while the server runs)", async () => {
  await Bun.write(join(dir, "chunk-new.js"), "2");
  expect(await status("/chunk-new.js")).toBe(200);
});

test("nothing else: missing files, the page by name, other folders", async () => {
  expect(await status("/missing.js")).toBe(404);
  expect(await status("/index.html")).toBe(404);
  expect(await status("/..%2Fsecret.txt")).toBe(404);
  expect(await status("/.env")).toBe(404);
});
