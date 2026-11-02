import { existsSync, watch } from "node:fs";
import { copyFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseDuration, type Duration } from "../sdk/duration";
import { insideGrid, overlaps } from "../shared/layout";
import { THEMES, type Board, type DashboardConfig, type DashboardSettings, type Placement, type WidgetInstance } from "../shared/protocol";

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
 * Validates and writes the layout, readable by hand: one widget per line, then each board with one
 * placement per line. The config watcher then reloads it and pushes it to every open dashboard.
 */
export async function saveConfig(raw: unknown, knownTypes: ReadonlySet<string>): Promise<void> {
  const { cell, gap, settings, widgets, boards } = validateConfig(raw, knownTypes);
  const list = (items: readonly unknown[], indent: string) => items.map((item) => `${indent}${JSON.stringify(item)}`).join(",\n");
  const boardLines = boards.map(
    ({ widgets: placed, ...size }) =>
      `    {"columns": ${size.columns}, "rows": ${size.rows}, "widgets": [\n${list(placed, "      ")}\n    ]}`,
  );
  await Bun.write(
    CONFIG_FILE,
    `{\n  "cell": ${JSON.stringify(cell)},\n  "gap": ${gap},\n${settings ? `  "settings": ${JSON.stringify(settings)},\n` : ""}  "widgets": [\n${list(widgets, "    ")}\n  ],\n  "boards": [\n${boardLines.join(",\n")}\n  ]\n}\n`,
  );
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
 * Widgets that no board shows are dropped.
 */
function validateConfig(raw: unknown, knownTypes: ReadonlySet<string>): DashboardConfig {
  const { cell, gap, settings, widgets, boards } = (raw ?? {}) as Partial<DashboardConfig>;
  if (raw && typeof raw === "object" && "grid" in raw && !boards) {
    throw new Error("config: old format (one `grid`, positions on each widget). Move positions into `boards` like config/default.json");
  }
  if (!cell || !isPositiveInt(cell.w) || !isPositiveInt(cell.h)) throw new Error("config: `cell` needs positive integer `w`/`h` (px)");
  if (!isNonNegativeInt(gap)) throw new Error("config: `gap` must be an integer >= 0");
  const cleanSettings = validateSettings(settings);
  if (!Array.isArray(widgets)) throw new Error("config: `widgets` must be an array");
  if (!Array.isArray(boards) || boards.length === 0) throw new Error("config: `boards` must be a non-empty array");

  const instances = new Map<string, WidgetInstance>();
  for (const w of widgets as WidgetInstance[]) {
    const where = `config: widget "${w?.id}"`;
    if (typeof w?.id !== "string" || !w.id) throw new Error("config: every widget needs a string `id`");
    if (typeof w.type !== "string") throw new Error(`${where}: \`type\` must be a string`);
    if (instances.has(w.id)) throw new Error(`${where}: duplicate id`);
    if (w.title !== undefined && typeof w.title !== "string") throw new Error(`${where}: \`title\` must be a string`);
    if (w.card !== undefined && typeof w.card !== "boolean") throw new Error(`${where}: \`card\` must be true or false`);
    if (w.interval !== undefined && !isDuration(w.interval)) {
      throw new Error(`${where}: \`interval\` must be a duration like "30s", "5m" or "1h"`);
    }
    if (w.settings !== undefined && (typeof w.settings !== "object" || w.settings === null || Array.isArray(w.settings))) {
      throw new Error(`${where}: \`settings\` must be an object`);
    }
    if (!knownTypes.has(w.type)) console.warn(`${where}: unknown type "${w.type}" (no folder in widgets/)`);
    instances.set(w.id, {
      id: w.id,
      type: w.type,
      ...(w.title !== undefined && { title: w.title }),
      ...(w.card !== undefined && { card: w.card }),
      ...(w.interval !== undefined && { interval: w.interval }),
      ...(w.settings && Object.keys(w.settings).length > 0 && { settings: w.settings }),
    });
  }

  const cleanBoards: Board[] = [];
  for (const b of boards as Board[]) {
    const where = `config: board ${b?.columns}×${b?.rows}`;
    if (!isPositiveInt(b?.columns) || !isPositiveInt(b.rows)) throw new Error("config: every board needs positive integer `columns`/`rows`");
    if (cleanBoards.some((other) => other.columns === b.columns && other.rows === b.rows)) throw new Error(`${where}: duplicate board size`);
    if (!Array.isArray(b.widgets)) throw new Error(`${where}: \`widgets\` must be an array`);
    const placed: Placement[] = [];
    for (const p of b.widgets) {
      const at = `${where}, widget "${p?.id}"`;
      if (!instances.has(p?.id)) throw new Error(`${at}: no widget with this id`);
      if (placed.some((other) => other.id === p.id)) throw new Error(`${at}: placed twice`);
      if (![p.x, p.y].every(isNonNegativeInt) || ![p.w, p.h].every(isPositiveInt)) {
        throw new Error(`${at}: x/y must be integers >= 0 and w/h integers >= 1`);
      }
      if (!insideGrid(p, b)) throw new Error(`${at}: does not fit in the grid`);
      const other = placed.find((q) => overlaps(q, p));
      if (other) throw new Error(`${at}: overlaps widget "${other.id}"`);
      placed.push({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h });
    }
    cleanBoards.push({ columns: b.columns, rows: b.rows, widgets: placed });
  }

  const shown = new Set(cleanBoards.flatMap((b) => b.widgets.map((p) => p.id)));
  return {
    cell: { w: cell.w, h: cell.h },
    gap,
    ...(cleanSettings && { settings: cleanSettings }),
    widgets: [...instances.values()].filter((w) => shown.has(w.id)),
    boards: cleanBoards,
  };
}

/** The dashboard's own settings, without unknown fields; undefined when none is set. */
function validateSettings(settings: unknown): DashboardSettings | undefined {
  if (settings === undefined) return undefined;
  if (typeof settings !== "object" || settings === null || Array.isArray(settings)) throw new Error("config: `settings` must be an object");
  const { theme } = settings as DashboardSettings;
  if (theme !== undefined && !THEMES.includes(theme)) throw new Error(`config: \`settings.theme\` must be one of ${THEMES.join(", ")}`);
  return theme === undefined ? undefined : { theme };
}

const isDuration = (value: unknown): value is Duration => {
  try {
    return typeof value === "string" && parseDuration(value as Duration) > 0;
  } catch {
    return false;
  }
};
const isNonNegativeInt = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
const isPositiveInt = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;
