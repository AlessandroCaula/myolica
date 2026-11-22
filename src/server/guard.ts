// Who may talk to the server. It listens on 127.0.0.1 only, but a website open in the browser can still try:
// - a normal cross-site request carries that site's Origin → writes are refused (`refuseWrite`);
// - "DNS rebinding": the site points its own name at 127.0.0.1, so to the browser the dashboard *is* that site
//   (same origin, readable responses). Its requests still name that site in the Host header → `local` refuses
//   any request not addressed to this computer by name.

/** A layout, or a note's text, is a few KB: anything near this is a mistake. */
const MAX_WRITE_BYTES = 256 * 1024;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** The host the request was addressed to, without the port: "127.0.0.1", "[::1]", "evil.example". */
function hostOf(request: Request): string {
  return (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
}

/** Wraps a route handler so it only answers requests addressed to this computer (see the top of this file). */
export function local<A extends [Request, ...unknown[]]>(handler: (...args: A) => Response | Promise<Response>) {
  return (...args: A): Response | Promise<Response> =>
    LOCAL_HOSTS.has(hostOf(args[0])) ? handler(...args) : new Response("Forbidden", { status: 403 });
}

/**
 * Every write must come from the dashboard's own page, as JSON: requiring JSON makes a cross-site request
 * need a CORS preflight, which this server never approves. Returns the refusal, or undefined if allowed.
 */
export function refuseWrite(request: Request): Response | undefined {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response("Expected JSON", { status: 415 });
  if (Number(request.headers.get("content-length")) > MAX_WRITE_BYTES)
    return new Response("Too large", { status: 413 });
  return undefined;
}

/**
 * A write's JSON body, or the answer refusing it: anything `refuseWrite` refuses, a body over the size limit (counted
 * while reading, so a request without a Content-Length can't get past it), or one that isn't JSON.
 */
export async function readWrite(request: Request): Promise<{ body: unknown } | Response> {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_WRITE_BYTES) return new Response("Too large", { status: 413 });
    chunks.push(chunk);
  }
  try {
    return { body: JSON.parse(new TextDecoder().decode(Buffer.concat(chunks))) };
  } catch {
    return Response.json({ error: "The request isn't valid JSON" }, { status: 400 });
  }
}
