// Serves the prebuilt page from dist/ in production (see scripts/build.ts). Files are read from disk on
// each request rather than held in memory: there are only a few, and the page is loaded rarely.

import { Glob } from "bun";
import { join } from "node:path";

const DIST = join(import.meta.dir, "../../dist");

/**
 * The page may load only its own files and talk only to this server, and no other site may embed it: if a
 * widget ever showed something hostile, the browser would still refuse to run or fetch anything foreign.
 * Inline styles are allowed because widgets use `style={...}`.
 */
const PAGE_POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

/** Routes for every file in dist/: "/" is index.html; the hashed JS/CSS files can be cached forever. */
export async function staticRoutes(): Promise<Record<string, () => Response>> {
  if (!(await Bun.file(join(DIST, "index.html")).exists())) {
    throw new Error("No prebuilt page in dist/: run `bun run build` (or `bun run start`, which builds first)");
  }
  const routes: Record<string, () => Response> = {};
  for await (const name of new Glob("*").scan(DIST)) {
    const page = name === "index.html";
    const headers: Record<string, string> = page
      ? { "Cache-Control": "no-cache", "Content-Security-Policy": PAGE_POLICY }
      : { "Cache-Control": "public, max-age=31536000, immutable" };
    routes[page ? "/" : `/${name}`] = () => new Response(Bun.file(join(DIST, name)), { headers });
  }
  return routes;
}
