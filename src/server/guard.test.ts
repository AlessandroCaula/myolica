import { describe, expect, test } from "bun:test";
import { local, readWrite, refuseWrite } from "./guard";

const ok = local(() => new Response("ok"));
/** A request to this server, as a browser would send it; `host` is who it was addressed to. */
const request = (host: string, init: RequestInit = {}) =>
  new Request("http://127.0.0.1:7777/api/config", {
    ...init,
    headers: { host, ...(init.headers as Record<string, string>) },
  });

describe("local", () => {
  test.each([["127.0.0.1:7777"], ["localhost:7777"], ["LOCALHOST"], ["[::1]:7777"]])(
    "answers requests addressed to %s",
    async (host) => {
      expect((await ok(request(host))).status).toBe(200);
    },
  );

  // DNS rebinding: a website pointing its own name at 127.0.0.1 still sends its own name as the host.
  test.each([["evil.example"], ["evil.example:7777"], ["127.0.0.1.evil.example"], [""]])(
    "refuses requests addressed to %s",
    async (host) => {
      expect((await ok(request(host))).status).toBe(403);
    },
  );
});

describe("refuseWrite", () => {
  const write = (headers: Record<string, string>, body = "{}") =>
    new Request("http://127.0.0.1:7777/api/config", {
      method: "PUT",
      body,
      headers: { "content-type": "application/json", ...headers },
    });

  test("allows JSON from the dashboard's own page, or without an Origin (e.g. curl)", () => {
    expect(refuseWrite(write({ origin: "http://127.0.0.1:7777" }))).toBeUndefined();
    expect(refuseWrite(write({}))).toBeUndefined();
  });

  test("refuses a write from another site", () => {
    expect(refuseWrite(write({ origin: "https://evil.example" }))?.status).toBe(403);
    // Same host, other port: another page on this computer.
    expect(refuseWrite(write({ origin: "http://127.0.0.1:8080" }))?.status).toBe(403);
  });

  // A form or a plain fetch from another site can send these without asking the server first (no CORS preflight).
  test.each([["text/plain"], ["application/x-www-form-urlencoded"], ["multipart/form-data"]])("refuses %s", (type) => {
    expect(refuseWrite(write({ "content-type": type }))?.status).toBe(415);
  });

  test("refuses anything too large to be a layout", () => {
    expect(refuseWrite(write({ "content-length": String(300 * 1024) }))?.status).toBe(413);
  });
});

describe("readWrite", () => {
  const request = (body: BodyInit) =>
    new Request("http://127.0.0.1:7777/api/config", {
      method: "PUT",
      body,
      headers: { "content-type": "application/json" },
    });

  test("the JSON body, or a 400 when it isn't JSON", async () => {
    expect(await readWrite(request('{"a":1}'))).toEqual({ body: { a: 1 } });
    expect(((await readWrite(request("{oops"))) as Response).status).toBe(400);
  });

  test("refuses a body over the limit even without a Content-Length (counted while reading)", async () => {
    // A stream has no Content-Length: the old header check let it through.
    const chunk = new Uint8Array(64 * 1024).fill(32);
    const stream = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 8; i++) controller.enqueue(chunk);
        controller.close();
      },
    });
    const answer = await readWrite(request(stream));
    expect((answer as Response).status).toBe(413);
  });
});
