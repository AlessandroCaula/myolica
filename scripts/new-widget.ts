// Scaffold a widget: `bun run new <name> [--client-only]`

import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { $ } from "bun";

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
  ? `import { defineWidget, SIZES } from "@myolica/sdk";

export default defineWidget()({
  title: "${title}",
  // One short line for the Add widget list: what it shows.
  description: "What this widget shows.",
  // Layouts in grid cells; the panel shows the largest one that fits (see SIZES for ready-made sets).
  sizes: SIZES.compact,
  defaultSize: "large",

  Component({ size }) {
    return <div>Hello from ${name} ({size.name} layout)</div>;
  },
});
`
  : `import { defineSettings, defineWidget, SIZES, Stat, type InferSettings } from "@myolica/sdk";
import type { ${pascal}Data } from "./server";

const settings = defineSettings({
  // Help under the field: what to enter, notes, then an example.
  label: { type: "string", default: "Hello", label: "Label", description: 'Shown under the number. Example: "Visitors".' },
});

export type ${pascal}Settings = InferSettings<typeof settings>;

export default defineWidget<${pascal}Data>()({
  title: "${title}",
  // One short line for the Add widget list: what it shows; and where the data comes from ("Data: …").
  description: "What this widget shows.",
  source: "Where the data comes from",
  // Layouts in grid cells; the panel shows the largest one that fits (see SIZES for ready-made sets).
  sizes: SIZES.compact,
  defaultSize: "large",
  settings,

  // small: just the number · medium and large: the number with its label
  Component({ data, settings, size }) {
    if (size.name === "small") return <Stat fill value={data.value} />;
    return <Stat value={data.value} label={settings.label} />;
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

console.log(`created widgets/${name}/ — restart \`bun run dev\` (new folders are picked up on start),
then press E on the dashboard and add it with "+ Add widget".`);
