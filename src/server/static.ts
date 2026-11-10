// Serves the prebuilt page from dist/ in production (see scripts/build.ts). Files are read from disk on
// each request rather than held in memory: there are only a few, and the page is loaded rarely.

import { join } from "node:path";

/** The project's dist/, or `MYOLICA_PAGE`: the copy inside the app (see scripts/build-app.ts). */
const DIST = process.env.MYOLICA_PAGE ?? join(import.meta.dir, "../../dist");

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

const PAGE_HEADERS = { "Cache-Control": "no-cache", "Content-Security-Policy": PAGE_POLICY };
/** The other files have a hash in their name, so they never change: cached forever. */
const FILE_HEADERS = { "Cache-Control": "public, max-age=31536000, immutable" };
/** A route of the page (the server's other routes take more than a request). */
export type PageRoute = (request: Request) => Response | Promise<Response>;
/** A file name of dist/ ("chunk-6ahv5ms7.js"): no folders, no "..". */
const FILE_NAME = /^[\w-]+\.[a-z0-9]+$/;

/**
 * Routes for the page in `dir` (dist/): "/" is index.html, "/<name>" its other files. Looked up on each request, not
 * listed at start: a rebuild gives the files new names, and a reload must find them without restarting the server.
 */
export async function staticRoutes(dir = DIST): Promise<Record<string, PageRoute>> {
  if (!(await Bun.file(join(dir, "index.html")).exists())) {
    throw new Error("No prebuilt page in dist/: run `bun run build` (or `bun run start`, which builds first)");
  }
  return {
    "/": () => new Response(Bun.file(join(dir, "index.html")), { headers: PAGE_HEADERS }),
    "/:name": async (request) => {
      const name = new URL(request.url).pathname.slice(1);
      const notFound = new Response("Not found", { status: 404 });
      if (!FILE_NAME.test(name) || name === "index.html") return notFound;
      const file = Bun.file(join(dir, name));
      return (await file.exists()) ? new Response(file, { headers: FILE_HEADERS }) : notFound;
    },
  };
}
