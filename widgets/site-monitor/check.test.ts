import { afterAll, expect, test } from "bun:test";
import { answeredUp, checkService, checkSite, reasonOf, serviceState } from "./check";
import { siteUrl } from "./listed";

// A local site that answers in every way a real one can.
const site = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  routes: {
    "/ok": () => new Response("a page"),
    "/login": () => new Response(null, { status: 401 }),
    "/moved": () => Response.redirect("https://example.com/", 301),
    "/broken": () => new Response(null, { status: 503 }),
    "/api/v2/status.json": () =>
      Response.json({ status: { indicator: "minor", description: "Partially Degraded Service" } }),
    "/slow": async () => {
      await Bun.sleep(300);
      return new Response("late");
    },
  },
});
afterAll(() => site.stop());

const at = (path: string) => new URL(path, site.url);
const never = new AbortController().signal;

test("a site that answers is up, with its response time", async () => {
  const check = await checkSite(at("/ok"), never);
  expect(check.up).toBe(true);
  expect(check.up && check.ms).toBeGreaterThanOrEqual(0);
});

test("a redirect or a 4xx still counts as up: the server answered", async () => {
  expect((await checkSite(at("/login"), never)).up).toBe(true);
  expect((await checkSite(at("/moved"), never)).up).toBe(true);
  expect([200, 301, 401, 404, 429, 499].every(answeredUp)).toBe(true);
});

test("a server error or no answer is down, with the reason", async () => {
  expect(await checkSite(at("/broken"), never)).toEqual({ up: false, reason: "Error 503" });
  expect(await checkSite(new URL("http://127.0.0.1:1/"), never)).toEqual({ up: false, reason: "Refused" });
  expect(answeredUp(500)).toBe(false);
});

test("the time is the time to answer", async () => {
  const check = await checkSite(at("/slow"), never);
  expect(check.up && check.ms).toBeGreaterThanOrEqual(290);
});

test("a stopped run isn't the site's fault: it throws instead of recording the site as down", async () => {
  const stop = new AbortController();
  const checking = checkSite(at("/slow"), stop.signal);
  stop.abort();
  await expect(checking).rejects.toThrow();
});

test("reasons from Bun's errors", () => {
  expect(reasonOf(new DOMException("The operation timed out.", "TimeoutError"))).toBe("No answer");
  expect(reasonOf(Object.assign(new TypeError("x"), { code: "ENOTFOUND" }))).toBe("Address not found");
  expect(reasonOf(Object.assign(new TypeError("x"), { code: "CERT_HAS_EXPIRED" }))).toBe("Certificate problem");
  expect(reasonOf(Object.assign(new TypeError("x"), { code: "ERR_TLS_CERT_ALTNAME_INVALID" }))).toBe(
    "Certificate problem",
  );
  expect(reasonOf(new Error("something else"))).toBe("Unreachable");
});

test("addresses: https added when missing, only http(s)", () => {
  expect(siteUrl("example.com")?.href).toBe("https://example.com/");
  expect(siteUrl("http://192.168.1.20:8123")?.href).toBe("http://192.168.1.20:8123/");
  expect(siteUrl("ftp://files.example.com")).toBeUndefined();
  expect(siteUrl("not an address")).toBeUndefined();
});

test("a status page's indicator: only critical is down", () => {
  expect(serviceState("none")).toBe("up");
  expect(serviceState("minor")).toBe("degraded");
  expect(serviceState("major")).toBe("degraded");
  expect(serviceState("maintenance")).toBe("degraded");
  expect(serviceState("critical")).toBe("down");
});

test("a status page's summary, read from any Statuspage address", async () => {
  expect(await checkService("My host", at("/").href, never)).toEqual({
    state: "degraded",
    text: "Partially Degraded Service",
  });
  // The summary is always at the site's root, whatever page of it was given.
  expect((await checkService("My host", at("/some/page").href, never)).state).toBe("degraded");
  await expect(checkService("Gone", "http://127.0.0.1:1/", never)).rejects.toThrow();
  await expect(checkService("Typo", "not an address", never)).rejects.toThrow("not a web address");
});
