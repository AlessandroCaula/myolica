import { afterAll, expect, test } from "bun:test";
import { proxyImage } from "../server/images";
import { fetchJson, HttpError } from "./http";

// A stand-in for a web service: a short JSON explanation, or a huge one.
const service = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  routes: {
    "/short": () => Response.json({ message: "Your API token is invalid." }, { status: 401 }),
    "/huge": () => new Response(`{"message":"${"x".repeat(10 * 1024 * 1024)}"}`, { status: 400 }),
  },
});
afterAll(() => service.stop(true));

const failure = (path: string) =>
  fetchJson(`${service.url}${path.slice(1)}`).then(
    () => undefined,
    (err: unknown) => err,
  );

test("a refused request shows the service's short explanation", async () => {
  const err = await failure("/short");
  expect(err).toBeInstanceOf(HttpError);
  expect((err as HttpError).status).toBe(401);
  expect((err as HttpError).message).toBe(`${service.url.host} responded 401: Your API token is invalid.`);
});

// Only good answers used to be capped: a hostile service could make an error's body as big as it liked.
test("an error's explanation is read only up to a limit", async () => {
  const err = await failure("/huge");
  expect((err as HttpError).status).toBe(400);
  expect((err as HttpError).message).toBe(`${service.url.host} responded 400`);
});

test("proxyImage hands out only web addresses", () => {
  expect(proxyImage("https://i.scdn.co/image/abc")).toMatch(/^\/api\/images\/\w+$/);
  expect(proxyImage("HTTP://example.com/a.png")).toMatch(/^\/api\/images\/\w+$/);
  for (const url of ["file:///etc/passwd", "javascript:alert(1)", "data:image/png;base64,AAAA", "ftp://x/a.png"]) {
    expect(proxyImage(url)).toBeUndefined();
  }
});
