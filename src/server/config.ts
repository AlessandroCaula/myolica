import { existsSync, watch } from "node:fs";
import { copyFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseDuration, type Duration } from "../sdk/duration";
import { insideGrid, overlaps } from "../shared/layout";
import type { DashboardConfig, GridConfig, WidgetInstance } from "../shared/protocol";

const CONFIG_DIR = join(import.meta.dir, "../../config");
const DEFAULT_CONFIG = join(CONFIG_DIR, "default.json");
/**
 * The layout in use. Normally the personal, git-ignored config/dashboard.json (created from the
 * default on first start). `MYOLICA_CONFIG=path/to/layout.json` uses another file, e.g. for testing.
 */
const CONFIG_FILE = process.env.MYOLICA_CONFIG
  ? resolve(process.env.MYOLICA_CONFIG)
  : join(CONFIG_DIR, "dashboard.json");

export async function loadConfig(knownTypes: ReadonlySet<string>): Promise<DashboardConfig> {
  if (!existsSync(CONFIG_FILE)) {
    if (process.env.MYOLICA_CONFIG) throw new Error(`config: ${CONFIG_FILE} does not exist`);
    await copyFile(DEFAULT_CONFIG, CONFIG_FILE);
  }
  return validateConfig(await Bun.file(CONFIG_FILE).json(), knownTypes);
}

/**
 * Validates and writes the layout (one widget per line, so the file stays easy to edit by hand).
 * The config watcher then reloads it and pushes it to every open dashboard.
 */
export async function saveConfig(raw: unknown, knownTypes: ReadonlySet<string>): Promise<void> {
  const { grid, widgets } = validateConfig(raw, knownTypes);
  const lines = widgets.map((widget) => `    ${JSON.stringify(widget)}`).join(",\n");
  await Bun.write(CONFIG_FILE, `{\n  "grid": ${JSON.stringify(grid)},\n  "widgets": [\n${lines}\n  ]\n}\n`);
}

/** Calls `onChange` (debounced) whenever the config file changes. Returns a stop function. */
export function watchConfig(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Watch the folder rather than the file: editors often save by replacing the file, which ends a
  // file watch. Other files in the folder are ignored (the OS may not report a name: then reload).
  const watcher = watch(dirname(CONFIG_FILE), (_event, filename) => {
    if (filename && filename !== basename(CONFIG_FILE)) return;
    clearTimeout(timer);
    timer = setTimeout(onChange, 150);
  });
  return () => watcher.close();
}

/**
 * Throws a readable error for anything that would break the dashboard; unknown widget types only warn.
 * Returns a clean copy with only the known fields, so nothing unexpected reaches the scheduler or the file.
 */
function validateConfig(raw: unknown, knownTypes: ReadonlySet<string>): DashboardConfig {
  const { grid, widgets } = (raw ?? {}) as Partial<DashboardConfig>;
  if (!grid || !isPositiveInt(grid.columns) || !isPositiveInt(grid.rows) || !(grid.gap >= 0)) {
    throw new Error("config: `grid` needs positive integer `columns`/`rows` and a `gap` >= 0");
  }
  if (!Array.isArray(widgets)) throw new Error("config: `widgets` must be an array");

  const clean: WidgetInstance[] = [];
  for (const w of widgets as WidgetInstance[]) {
    const where = `config: widget "${w?.id}"`;
    if (typeof w?.id !== "string" || !w.id) throw new Error("config: every widget needs a string `id`");
    if (typeof w.type !== "string") throw new Error(`${where}: \`type\` must be a string`);
    if (clean.some((other) => other.id === w.id)) throw new Error(`${where}: duplicate id`);
    if (![w.x, w.y].every(isNonNegativeInt) || ![w.w, w.h].every(isPositiveInt)) {
      throw new Error(`${where}: x/y must be integers >= 0 and w/h integers >= 1`);
    }
    if (!insideGrid(w, grid)) throw new Error(`${where}: does not fit in the grid`);
    const other = clean.find((placed) => overlaps(placed, w));
    if (other) throw new Error(`${where}: overlaps widget "${other.id}"`);
    if (w.title !== undefined && typeof w.title !== "string") throw new Error(`${where}: \`title\` must be a string`);
    if (w.card !== undefined && typeof w.card !== "boolean") throw new Error(`${where}: \`card\` must be true or false`);
    if (w.interval !== undefined && !isDuration(w.interval)) {
      throw new Error(`${where}: \`interval\` must be a duration like "30s", "5m" or "1h"`);
    }
    if (w.settings !== undefined && (typeof w.settings !== "object" || w.settings === null || Array.isArray(w.settings))) {
      throw new Error(`${where}: \`settings\` must be an object`);
    }
    if (!knownTypes.has(w.type)) console.warn(`${where}: unknown type "${w.type}" (no folder in widgets/)`);

    clean.push({
      id: w.id,
      type: w.type,
      x: w.x,
      y: w.y,
      w: w.w,
      h: w.h,
      ...(w.title !== undefined && { title: w.title }),
      ...(w.card !== undefined && { card: w.card }),
      ...(w.interval !== undefined && { interval: w.interval }),
      ...(w.settings && Object.keys(w.settings).length > 0 && { settings: w.settings }),
    });
  }
  const cleanGrid: GridConfig = { columns: grid.columns, rows: grid.rows, gap: grid.gap };
  return { grid: cleanGrid, widgets: clean };
}

const isNonNegativeInt = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
const isDuration = (value: unknown): value is Duration => {
  try {
    return typeof value === "string" && parseDuration(value as Duration) > 0;
  } catch {
    return false;
  }
};
const isPositiveInt = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
