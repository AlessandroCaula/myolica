// Remote images (album covers, …) reach the page through this server, so the page never loads anything
// from the internet. Only URLs a widget's server part handed out can be fetched (not an open proxy), and the
// bytes aren't kept here: the browser caches each image for good, since its address never changes.

import { BROWSER_HEADERS, readBody } from "../sdk/http";
import { isWebAddress } from "../shared/web-address";

/** Enough for every image of every widget at once; the oldest are forgotten first. */
const MAX_KNOWN = 2000;
/** A thumbnail is a few KB: anything near this isn't one. */
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
/** Plain pictures only: an SVG can carry scripts, which would run with the dashboard's rights if opened. */
const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif|avif)$/;
const HEADERS = {
  "Cache-Control": "public, max-age=31536000, immutable",
  // Belt and braces: never guess another type, and never run anything even if opened as a page.
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "sandbox",
};

/** Image id → remote URL. Ids are hashes of the URL, so they stay the same across restarts. */
const known = new Map<string, string>();

/**
 * The page-local address of a remote image. Call it in `server.ts`, and send the result to the widget. Undefined for
 * anything but a web address (http/https): the server never reads a `file:` or other local address for the page.
 */
export function proxyImage(url: string): string | undefined {
  if (!isWebAddress(url)) return undefined;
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
    const res = await fetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!res.ok || !IMAGE_TYPES.test(type)) return new Response("Image unavailable", { status: 502 });
    return new Response(await readBody(res, MAX_BYTES), { headers: { ...HEADERS, "Content-Type": type } });
  } catch {
    return new Response("Image unavailable", { status: 502 });
  }
}
