// Scaffold a widget: `bun run new <name> [--client-only]`

import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--"));
const clientOnly = args.includes("--client-only");

if (!name || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.error("usage: bun run new <kebab-case-name> [--client-only]");
  process.exit(1);
}

const dir = join(import.meta.dir, "..", "widgets", name);
if (await Bun.file(join(dir, "widget.tsx")).exists()) {
  console.error(`widgets/${name} already exists`);
  process.exit(1);
}

const pascal = name.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
const title = name.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const widget = clientOnly
  ? `import { defineWidget } from "@myolica/sdk";

export default defineWidget({
  title: "${title}",
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 2, h: 1 },

  // size.tier is "xs" | "s" | "m" | "l" and size.shape is "wide" | "square" | "tall":
  // show more or less as the panel grows.
  Component({ size }) {
    return <div>Hello from ${name} ({size.tier}, {size.shape})</div>;
  },
});
`
  : `import { atLeast, defineSettings, defineWidget, Stat, type InferSettings } from "@myolica/sdk";
import type { ${pascal}Data } from "./server";

const settings = defineSettings({
  label: { type: "string", default: "Hello", label: "Label" },
});

export type ${pascal}Settings = InferSettings<typeof settings>;

export default defineWidget<${pascal}Data, typeof settings>({
  title: "${title}",
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 2, h: 1 },
  settings,

  // size.tier is "xs" | "s" | "m" | "l" and size.shape is "wide" | "square" | "tall":
  // show more or less as the panel grows.
  Component({ data, settings, size }) {
    return <Stat value={data.value} label={atLeast(size.tier, "s") ? settings.label : undefined} />;
  },
});
`;

const server = `import { defineServer, type DataOf, type ServerContext } from "@myolica/sdk/server";
import type { ${pascal}Settings } from "./widget";

const server = defineServer({
  interval: "1m",

  async fetch({ settings, signal }: ServerContext<${pascal}Settings>) {
    // Fetch or compute here. Pass \`signal\` to fetch()/run() so timeouts work.
    // Return only what the UI needs.
    return { value: Math.round(Math.random() * 100) };
  },
});

export default server;
export type ${pascal}Data = DataOf<typeof server>;
`;

await mkdir(dir, { recursive: true });
await Bun.write(join(dir, "widget.tsx"), widget);
if (!clientOnly) await Bun.write(join(dir, "server.ts"), server);
await $`bun ${join(import.meta.dir, "gen-registry.ts")}`.quiet();

console.log(`created widgets/${name}/ — add it to config/dashboard.json:
  { "id": "${name}", "type": "${name}", "x": 0, "y": 0, "w": 4, "h": 2 }
then restart \`bun run dev\` (new folders are picked up on start).`);
