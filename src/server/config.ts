import { existsSync, watch } from "node:fs";
import { copyFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { DashboardConfig, WidgetInstance } from "../shared/protocol";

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

/** Calls `onChange` (debounced) whenever the config's folder changes. Returns a stop function. */
export function watchConfig(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watcher = watch(dirname(CONFIG_FILE), () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 150);
  });
  return () => watcher.close();
}

/** Throws a readable error for anything that would break the dashboard. Unknown widget types only warn. */
export function validateConfig(raw: unknown, knownTypes: ReadonlySet<string>): DashboardConfig {
  const config = raw as DashboardConfig;
  const { grid, widgets } = config ?? {};
  if (!grid || !isPositiveInt(grid.columns) || !isPositiveInt(grid.rows) || !(grid.gap >= 0)) {
    throw new Error("config: `grid` needs positive integer `columns`/`rows` and a `gap` >= 0");
  }
  if (!Array.isArray(widgets)) throw new Error("config: `widgets` must be an array");

  const ids = new Set<string>();
  for (const w of widgets as WidgetInstance[]) {
    const where = `config: widget "${w?.id}"`;
    if (typeof w?.id !== "string" || !w.id) throw new Error("config: every widget needs a string `id`");
    if (ids.has(w.id)) throw new Error(`${where}: duplicate id`);
    ids.add(w.id);
    if (![w.x, w.y].every(isNonNegativeInt) || ![w.w, w.h].every(isPositiveInt)) {
      throw new Error(`${where}: x/y must be integers >= 0 and w/h integers >= 1`);
    }
    if (w.x + w.w > grid.columns || w.y + w.h > grid.rows) throw new Error(`${where}: does not fit in the grid`);
    if (!knownTypes.has(w.type)) console.warn(`${where}: unknown type "${w.type}" (no folder in widgets/)`);
  }
  return config;
}

const isNonNegativeInt = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
const isPositiveInt = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
