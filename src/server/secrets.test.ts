import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Secrets } from "./secrets";

let dir: string;
let file: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "myolica-secrets-"));
  file = join(dir, "secrets.json");
});
afterAll(() => rm(dir, { recursive: true }));
afterEach(async () => {
  delete process.env.TEST_KEY;
  await rm(file, { force: true });
});

test("saves a key in a file only this user can read, and loads it back", async () => {
  await new Secrets(file).set("TEST_KEY", "abc123");
  expect((await stat(file)).mode & 0o777).toBe(0o600);
  const again = new Secrets(file);
  await again.load();
  expect(again.get("TEST_KEY")).toBe("abc123");
  expect(again.status("TEST_KEY")).toEqual({ set: "saved", refused: false });
});

test("removes a key", async () => {
  const secrets = new Secrets(file);
  await secrets.set("TEST_KEY", "abc123");
  await secrets.set("TEST_KEY", null);
  expect(secrets.get("TEST_KEY")).toBeUndefined();
  expect(secrets.status("TEST_KEY").set).toBe("missing");
  expect(await Bun.file(file).json()).toEqual({});
});

test("a key in .env wins, and says so", async () => {
  const secrets = new Secrets(file);
  await secrets.set("TEST_KEY", "saved-one");
  process.env.TEST_KEY = "from-env";
  expect(secrets.get("TEST_KEY")).toBe("from-env");
  expect(secrets.status("TEST_KEY").set).toBe("env");
});

test("a broken file means no keys (and the server still starts)", async () => {
  await Bun.write(file, "{ not json");
  const secrets = new Secrets(file);
  await secrets.load();
  expect(secrets.status("TEST_KEY").set).toBe("missing");
});

test("keeps only values that look like keys", async () => {
  await Bun.write(file, JSON.stringify({ TEST_KEY: "has spaces in it", OTHER: 5 }));
  const secrets = new Secrets(file);
  await secrets.load();
  expect(secrets.get("TEST_KEY")).toBeUndefined();
});

test("two saves at once both stay", async () => {
  const secrets = new Secrets(file);
  await Promise.all([secrets.set("A_KEY", "first"), secrets.set("B_KEY", "second")]);
  expect(await Bun.file(file).json()).toEqual({ A_KEY: "first", B_KEY: "second" });
});

test("a refused key says so until it works again or is changed", async () => {
  const secrets = new Secrets(file);
  await secrets.set("TEST_KEY", "typo");
  secrets.report("TEST_KEY", false);
  expect(secrets.status("TEST_KEY")).toEqual({ set: "saved", refused: true });
  secrets.report("TEST_KEY", true);
  expect(secrets.status("TEST_KEY").refused).toBe(false);
  secrets.report("TEST_KEY", false);
  await secrets.set("TEST_KEY", "fixed");
  expect(secrets.status("TEST_KEY").refused).toBe(false);
});
