// Remote images (album covers, …) reach the page through this server, so the page never loads anything
// from the internet. Only URLs a widget's server part handed out can be fetched (not an open proxy), and the
// bytes aren't kept here: the browser caches each image for good, since its address never changes.

const HEADERS = { "User-Agent": "Mozilla/5.0 (Macintosh) Myolica" };
/** Enough for every image of every widget at once; the oldest are forgotten first. */
const MAX_KNOWN = 2000;
/** A thumbnail is a few KB: anything near this isn't one. */
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

/** Image id → remote URL. Ids are hashes of the URL, so they stay the same across restarts. */
const known = new Map<string, string>();

/** The page-local address of a remote image. Call it in `server.ts`, and send the result to the widget. */
export function proxyImage(url: string): string {
  const id = Bun.hash(url).toString(36);
  known.delete(id); // re-inserted at the end: recently used images are forgotten last
  known.set(id, url);
  if (known.size > MAX_KNOWN) known.delete(known.keys().next().value!);
  return `/api/images/${id}`;
}

/** `GET /api/images/:id`. */
export async function imageResponse(id: string): Promise<Response> {
  const url = known.get(id);
  if (!url) return new Response("Unknown image", { status: 404 });
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return new Response("Image unavailable", { status: 502 });
    if (Number(res.headers.get("content-length")) > MAX_BYTES) return new Response("Image too large", { status: 502 });
    const body = await res.arrayBuffer();
    if (body.byteLength > MAX_BYTES) return new Response("Image too large", { status: 502 });
    return new Response(body, {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("Image unavailable", { status: 502 });
  }
}
