// Prebuild the page for production: `bun run build` → dist/ (index.html + hashed, minified JS/CSS).
// The production server only serves these files, so Bun's bundler never runs (or stays in memory) there.

import { rm } from "node:fs/promises";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "dist");

await rm(OUT, { recursive: true, force: true });
const result = await Bun.build({
  entrypoints: [join(ROOT, "src/web/index.html")],
  outdir: OUT,
  target: "browser",
  minify: true,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
for (const output of result.outputs) {
  console.log(`dist/${output.path.slice(OUT.length + 1).padEnd(24)} ${(output.size / 1024).toFixed(1)} KB`);
}
