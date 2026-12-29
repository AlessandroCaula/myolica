// The README's parts that follow the code. `bun run readme` rewrites the widget list from the widgets' own
// definitions (title, description, data source, layouts, settings, keys), so a new widget gets its section in the same
// form as the others. `--images` also retakes every picture: headless Chrome on a test server with the first-run
// board and the demo settings below (no API keys, nothing personal), in demo mode (widgets with a `demo` show it
// instead of fetching). A picture that still can't be taken keeps its old version. `--check` only says whether the
// widget list is up to date and every picture exists, with none left over, without writing anything (for CI): it
// can't tell an old picture from a new one.
//
// usage: bun run readme [--images] [--check]

import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import DEFAULT_LAYOUT from "../config/default.json";
import type { SettingSpec } from "../src/sdk/settings";
import { widgets } from "../src/server/registry";
import type { DashboardConfig, Placement, WidgetInstance } from "../src/shared/protocol";
import { type BuiltInTheme, DEFAULT_THEME } from "../src/shared/themes";
import { type Cdp, launchChrome } from "./cdp";

const ROOT = join(import.meta.dir, "..");
const README = join(ROOT, "README.md");
/** Where the pictures live, as the README links them (from the repository's root). */
const IMAGES = ".github/readme";
const START = "<!-- widgets:start (written by `bun run readme`) -->";
const END = "<!-- widgets:end -->";
const PORT = 7795;

/**
 * The demo's settings: places and choices anyone could have, so the pictures show nothing personal. News from tech
 * feeds only: world news can put any headline on the project's front page.
 */
const DEMO_LOCATION = "London";
const DEMO_SETTINGS: Record<string, Record<string, unknown>> = {
  football: { team: "Arsenal" },
  electricity: { zone: "Germany" },
  note: { text: "Dentist on Thursday at 10:00.\nBring the blue folder." },
  news: {
    feeds:
      "Hacker News: https://news.ycombinator.com/rss; Ars Technica: https://feeds.arstechnica.com/arstechnica/index; " +
      "The Verge: https://www.theverge.com/rss/index.xml",
  },
};
/**
 * To-dos, as many as the panel shows without scrolling (the pictures can't show a scroll bar): one in a panel one
 * cell high, then three more per cell. Short, so a narrow panel doesn't wrap them.
 */
const DEMO_TASKS = ["[ ] Dentist", "[x] Water plants", "[ ] Call the bank", "[ ] Buy milk", "[x] Pay rent", "[ ] Gym"];
const tasksFor = (height: number) => DEMO_TASKS.slice(0, 3 * height - 2).join("\n");
/** The themes shown side by side: not the default, which every other picture shows already. Dark and light alternate, as a checkerboard. */
const DEMO_THEMES = ["night", "light", "sand", "espresso"] as const satisfies readonly BuiltInTheme[];
/**
 * A few widgets, each at several sizes, packed together as titled cards, a widget's sizes next to each other: that any
 * widget can be resized, and that it shows more as it grows. 11×4, every cell filled.
 */
const SIZES_PICTURE: (Placement & { type: string })[] = [
  { id: "weather-large", type: "weather", x: 0, y: 0, w: 2, h: 2 },
  { id: "weather-tall", type: "weather", x: 2, y: 0, w: 1, h: 2 },
  { id: "weather-wide", type: "weather", x: 0, y: 2, w: 3, h: 1 },
  { id: "weather-medium", type: "weather", x: 0, y: 3, w: 2, h: 1 },
  { id: "weather-small", type: "weather", x: 2, y: 3, w: 1, h: 1 },
  { id: "electricity-large", type: "electricity", x: 3, y: 0, w: 2, h: 2 },
  { id: "electricity-wide", type: "electricity", x: 5, y: 0, w: 3, h: 1 },
  { id: "electricity-medium", type: "electricity", x: 5, y: 1, w: 2, h: 1 },
  { id: "electricity-small", type: "electricity", x: 7, y: 1, w: 1, h: 1 },
  { id: "stocks-wide", type: "stocks", x: 3, y: 2, w: 4, h: 1 },
  { id: "stocks-tall", type: "stocks", x: 7, y: 2, w: 1, h: 2 },
  { id: "stocks-medium", type: "stocks", x: 3, y: 3, w: 3, h: 1 },
  { id: "stocks-small", type: "stocks", x: 6, y: 3, w: 1, h: 1 },
  { id: "calendar-medium", type: "calendar", x: 8, y: 0, w: 2, h: 1 },
  { id: "calendar-small", type: "calendar", x: 10, y: 0, w: 1, h: 1 },
  { id: "todo-large", type: "todo", x: 8, y: 1, w: 2, h: 2 },
  { id: "todo-tall", type: "todo", x: 10, y: 1, w: 1, h: 2 },
  { id: "todo-medium", type: "todo", x: 8, y: 3, w: 2, h: 1 },
  { id: "todo-small", type: "todo", x: 10, y: 3, w: 1, h: 1 },
];

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");

type Definition = (typeof widgets)[string]["definition"];
const types = Object.keys(widgets).sort((a, b) =>
  widgets[a]!.definition.title.localeCompare(widgets[b]!.definition.title, "en"),
);
const area = ({ w, h }: { w: number; h: number }) => w * h;
/** A widget's layouts, smallest first. */
const sizesOf = (definition: Definition) =>
  Object.entries(definition.sizes).sort(([, a], [, b]) => area(a) - area(b) || a.w - b.w);
const widgetImage = (type: string) => `${IMAGES}/widgets/${type}.webp`;
/**
 * A widget with no picture: it can't work without an API key and has no demo (the pictures use no keys; a real one
 * would show its owner's data).
 */
function noPicture(type: string): boolean {
  const { definition, server } = widgets[type]!;
  return Object.values(definition.keys ?? {}).some((key) => key.required) && !server?.demo;
}
/** The pictures above the widget list. */
const PAGE_IMAGES = { hero: `${IMAGES}/hero.webp`, themes: `${IMAGES}/themes.webp`, sizes: `${IMAGES}/sizes.webp` };
/** The widest a widget's picture gets, in cells: its layouts wrap onto another row past it, as on a real board. */
const PICTURE_COLUMNS = 12;

/** A setting's help in one sentence: its first, without the example ("e.g." and "i.e." don't end it). */
function firstSentence(description = ""): string {
  const text = description.split("Example:")[0]!.trim();
  return (/^.+?(?<!\b(?:e\.g|i\.e))[.!?](?=\s|$)/.exec(text)?.[0] ?? text).replaceAll("|", "\\|");
}

/** One widget's section: a collapsible line, with its picture, facts and settings inside. */
function section(type: string): string {
  const definition = widgets[type]!.definition;
  const settings = Object.values((definition.settings ?? {}) as Record<string, SettingSpec>).filter(
    (spec) => !spec.hidden && spec.label,
  );
  const facts = [
    definition.source && `**Data:** ${definition.source}`,
    `**Sizes:** ${sizesOf(definition)
      .map(([name, { w, h }]) => `${name} ${w}×${h}`)
      .join(", ")}`,
    ...Object.entries(definition.keys ?? {}).map(
      ([name, key]) =>
        `**API key:** [${key.service}](${key.signup}) (\`${name}\` in \`.env\`), ${key.required ? `needed${key.onlyWith ? ` for ${key.service}` : ""}` : "optional"}. ${key.purpose}`,
    ),
  ].filter(Boolean);
  return [
    "<details>",
    `<summary><b>${definition.title}</b> · ${definition.description ?? ""}</summary>`,
    "",
    noPicture(type)
      ? "<i>No picture: it shows your own data, and needs an API key to show anything.</i>"
      : `<img src="${widgetImage(type)}" alt="The ${definition.title} widget at each of its sizes">`,
    "",
    facts.join("<br>\n"),
    ...(settings.length > 0
      ? [
          "",
          "| Setting | What it does |",
          "|---|---|",
          ...settings.map((spec) => `| ${spec.label} | ${firstSentence(spec.description)} |`),
        ]
      : []),
    "",
    "</details>",
  ].join("\n");
}

// GitHub draws the collapsed widgets with no space between them: a <br> between each two gives one empty line.
const generated = [START, types.map(section).join("\n\n"), END].join("\n\n");

const readme = await Bun.file(README).text();
const start = readme.indexOf(START);
const end = readme.indexOf(END);
if (start < 0 || end < start) throw new Error(`README.md needs the markers ${START} and ${END}`);
const updated = readme.slice(0, start) + generated + readme.slice(end + END.length);

if (checkOnly) {
  const widgetPictures = types.filter((type) => !noPicture(type)).map(widgetImage);
  const missing = [...widgetPictures, ...Object.values(PAGE_IMAGES)].filter((path) => !existsSync(join(ROOT, path)));
  if (updated !== readme) console.error("README.md's widget list is out of date: run `bun run readme`");
  if (missing.length) console.error(`Missing pictures (run \`bun run readme --images\`): ${missing.join(", ")}`);
  const folder = join(ROOT, IMAGES, "widgets");
  const leftover = (existsSync(folder) ? await readdir(folder) : [])
    .filter((file) => file.endsWith(".webp"))
    .map((file) => `${IMAGES}/widgets/${file}`)
    .filter((path) => !widgetPictures.includes(path));
  if (leftover.length) console.error(`Pictures of no widget (delete them): ${leftover.join(", ")}`);
  process.exit(updated !== readme || missing.length || leftover.length ? 1 : 0);
}

await Bun.write(README, updated);
console.log(`README.md: ${types.length} widgets`);
if (args.includes("--images")) await takeImages();

// ---------------------------------------------------------------------------------------------------------------

/** The first-run board, with the demo's location, settings and theme. */
function firstRunLayout(theme: BuiltInTheme = DEFAULT_THEME): DashboardConfig {
  const layout = structuredClone(DEFAULT_LAYOUT) as DashboardConfig;
  return {
    ...layout,
    settings: { theme, location: DEMO_LOCATION },
    widgets: withDemoSettings(layout.widgets, layout.boards[0]!.widgets),
  };
}

/** A layout of `placed` widgets on one board of `columns` × `rows`, with the demo's settings. */
function boardLayout(instances: WidgetInstance[], placed: Placement[], columns: number, rows: number): DashboardConfig {
  return {
    ...(DEFAULT_LAYOUT as DashboardConfig),
    settings: { theme: DEFAULT_THEME, location: DEMO_LOCATION },
    widgets: withDemoSettings(instances, placed),
    boards: [{ columns, rows, widgets: placed }],
  };
}

/** The widgets with the demo's settings, for the panels they're `placed` in; the layout's own (the welcome note) win. */
function withDemoSettings(instances: WidgetInstance[], placed: Placement[]): WidgetInstance[] {
  return instances.map((instance) => {
    const height = placed.find((p) => p.id === instance.id)?.h ?? 1;
    const demo = { ...DEMO_SETTINGS[instance.type], ...(instance.type === "todo" && { tasks: tasksFor(height) }) };
    return Object.keys(demo).length > 0 ? { ...instance, settings: { ...demo, ...instance.settings } } : instance;
  });
}

/**
 * One widget at each of its layouts, smallest first, side by side and wrapping
 * onto a new row past `PICTURE_COLUMNS`. Each panel is a card titled with its layout's name and size.
 */
function widgetLayout(type: string): { layout: DashboardConfig; columns: number; rows: number } {
  const panels = sizesOf(widgets[type]!.definition).map(([name, size]) => ({ name, ...size }));
  const instances: WidgetInstance[] = [];
  const placed: Placement[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  let columns = 0;
  for (const { name, w, h } of panels) {
    if (x > 0 && x + w > PICTURE_COLUMNS) {
      y += rowHeight;
      x = 0;
      rowHeight = 0;
    }
    const id = `${type}-${name}-${w}x${h}`;
    instances.push({ id, type, title: `${name} · ${w}×${h}`, card: true });
    placed.push({ id, x, y, w, h });
    x += w;
    rowHeight = Math.max(rowHeight, h);
    columns = Math.max(columns, x);
  }
  const rows = y + rowHeight;
  return { layout: boardLayout(instances, placed, columns, rows), columns, rows };
}

/** The window size that shows `columns` × `rows` cells at their natural size (cells plus the gaps around them). */
function naturalSize(columns: number, rows: number) {
  const { cell, gap } = DEFAULT_LAYOUT;
  return { width: columns * cell.w + (columns + 1) * gap, height: rows * cell.h + (rows + 1) * gap };
}

async function takeImages() {
  await $`bun run build`.cwd(ROOT).quiet();
  // Its own folder: no layout, keys or .env of this computer (the server reads .env from where it runs).
  const dir = await mkdtemp(join(tmpdir(), "myolica-readme-"));
  const layoutFile = join(dir, "dashboard.json");
  await Bun.write(layoutFile, JSON.stringify(firstRunLayout()));
  const server = Bun.spawn(["bun", join(ROOT, "src/server/index.ts")], {
    cwd: dir,
    env: {
      PATH: process.env.PATH ?? "",
      HOME: dir,
      NODE_ENV: "production",
      PORT: String(PORT),
      MYOLICA_CONFIG: layoutFile,
      MYOLICA_DEMO: "1",
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  let chrome: Awaited<ReturnType<typeof launchChrome>> | undefined;
  /** Writes a picture; one that couldn't be taken (the line above says why) keeps its old version. */
  const save = async (path: string, base64: string | undefined) => {
    if (base64 === undefined) return console.warn(`${path}  kept the old picture`);
    const bytes = Buffer.from(base64, "base64");
    await Bun.write(join(ROOT, path), bytes);
    console.log(`${path}  ${Math.round(bytes.length / 1024)} KB`);
  };

  try {
    chrome = await launchChrome(9334);
    const { cdp } = chrome;
    await mkdir(join(ROOT, IMAGES, "widgets"), { recursive: true });
    await serverReady(server);
    const board = naturalSize(12, 6);
    const shoot = (layout: DashboardConfig, size: { width: number; height: number }, grid: string) =>
      shot(cdp, layoutFile, layout, size, grid);

    await save(PAGE_IMAGES.hero, await shoot(firstRunLayout(), board, "12x6"));

    const themes: string[] = [];
    for (const theme of DEMO_THEMES) {
      const picture = await shoot(firstRunLayout(theme), board, "12x6");
      if (picture) themes.push(picture);
    }
    await save(
      PAGE_IMAGES.themes,
      themes.length === DEMO_THEMES.length
        ? await composite(
            cdp,
            themes.map((data, i) => ({ data, caption: DEMO_THEMES[i]! })),
            2,
            board.width,
          )
        : undefined,
    );

    const instances = SIZES_PICTURE.map(({ id, type, w, h }) => ({
      id,
      type,
      title: `${widgets[type]!.definition.title} · ${w}×${h}`,
      card: true,
    }));
    const placed = SIZES_PICTURE.map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
    await save(PAGE_IMAGES.sizes, await shoot(boardLayout(instances, placed, 11, 4), naturalSize(11, 4), "11x4"));

    for (const type of types.filter((type) => !noPicture(type))) {
      const { layout, columns, rows } = widgetLayout(type);
      await save(widgetImage(type), await shoot(layout, naturalSize(columns, rows), `${columns}x${rows}`));
    }
  } finally {
    await chrome?.close();
    server.kill();
    await rm(dir, { recursive: true, force: true });
  }
}

/** Says why a picture can't be taken (`save` then keeps the old one). */
function warn(why: string): undefined {
  console.warn(`  ${why}`);
  return undefined;
}

/** Waits until the test server answers; throws if it exited (port taken, a broken build) or never does. */
async function serverReady(server: Bun.Subprocess) {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null)
      throw new Error(`the test server exited (code ${server.exitCode}): is port ${PORT} taken?`);
    if (
      await fetch(`http://127.0.0.1:${PORT}/`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await Bun.sleep(200);
  }
  throw new Error("the test server didn't answer in 10 s");
}

/**
 * Loads `layout` into the test server and screenshots the page at `size`, once every panel has its data. Undefined
 * when a panel still has none (or an error) after a few tries: the caller keeps the old picture.
 */
async function shot(
  cdp: Cdp,
  layoutFile: string,
  layout: DashboardConfig,
  size: { width: number; height: number },
  grid: string,
) {
  await Bun.write(layoutFile, JSON.stringify(layout));
  await cdp.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile: false });
  // The server's file watcher reloads the layout a moment after it's written: reload the page until it shows this
  // one (its theme and its panels), not the previous picture's.
  const ids = layout.boards[0]!.widgets.map((p) => p.id).sort();
  const shows = `document.documentElement.dataset.theme === ${JSON.stringify(layout.settings?.theme ?? DEFAULT_THEME)} &&
    JSON.stringify([...document.querySelectorAll(".panel")].map((p) => p.dataset.widget).sort()) === ${JSON.stringify(JSON.stringify(ids))}`;
  for (let i = 0; ; i++) {
    if (i === 20) return warn("the page never showed this layout");
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/?grid=${grid}` });
    await Bun.sleep(500);
    const { result } = await cdp.send("Runtime.evaluate", { expression: shows, returnByValue: true });
    if (result.value) break;
  }
  // Every panel has its data and a moment to draw it. A service can refuse a burst of requests (every layout of a
  // widget is its own instance, fetching at once): those panels are refreshed ("Refresh now") after a pause, a little
  // apart.
  for (let round = 0; ; round++) {
    await settled(cdp);
    const { waiting, broken } = await unfinishedWidgets(cdp);
    if (broken.length > 0) return warn(`can't show (a refresh won't help): ${broken.join(", ")}`);
    if (waiting.length === 0) break;
    if (round === 3) return warn(`still no data after 3 refreshes: ${waiting.join(", ")}`);
    await Bun.sleep(15_000); // the service asked us to slow down
    for (const id of waiting) {
      await Bun.sleep(1000);
      // It answers when the run ends: refused (409) or failed (502) with why in JSON; a guard refuses in plain text.
      const response = await fetch(`http://127.0.0.1:${PORT}/api/widgets/${encodeURIComponent(id)}/refresh`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }).catch(() => undefined);
      if (!response?.ok) {
        const why = (await response?.json().catch(() => undefined)) as { error?: string } | undefined;
        console.warn(`  refresh of ${id}: ${why?.error ?? response?.status ?? "no answer"}`);
      }
    }
  }
  // The data names its pictures (covers) before they've downloaded: wait for them, and say which never came.
  const missing = await picturesShown(cdp);
  if (missing.length > 0) console.warn(`  pictures missing in: ${missing.join(", ")}`);
  await Bun.sleep(1500);
  await cdp.send("Runtime.evaluate", {
    expression: `document.head.insertAdjacentHTML("beforeend", "<style>.edit-corner { display: none !important }</style>")`,
  });
  const { data } = await cdp.send("Page.captureScreenshot", { format: "webp", quality: 80 });
  return data as string;
}

/**
 * Waits until every picture shown has loaded (or 15 s); the widgets with one that has no address or failed. Only
 * pictures inside their panel count: rows past its edge are never shown, and lazy images there never load.
 */
async function picturesShown(cdp: Cdp): Promise<string[]> {
  const shown = `[...document.images].filter((img) => {
    const panel = img.closest(".panel-body")?.getBoundingClientRect(), box = img.getBoundingClientRect();
    return panel && box.width > 0 && box.top < panel.bottom && box.bottom > panel.top && box.left < panel.right && box.right > panel.left;
  })`;
  for (let i = 0; i < 60; i++) {
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: `${shown}.every((img) => img.complete)`,
      returnByValue: true,
    });
    if (result.value) break;
    await Bun.sleep(250);
  }
  const { result } = await cdp.send("Runtime.evaluate", {
    expression: `[...new Set(${shown}
      .filter((img) => !img.getAttribute("src") || img.naturalWidth === 0)
      .map((img) => img.closest(".panel")?.dataset.widget))]`,
    returnByValue: true,
  });
  return result.value as string[];
}

/** Waits until no panel is loading (or 20 s). */
async function settled(cdp: Cdp) {
  for (let i = 0; i < 80; i++) {
    await Bun.sleep(250);
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: `document.querySelector(".panel") !== null && document.querySelector('.panel[data-state="loading"]') === null`,
      returnByValue: true,
    });
    if (result.value) return;
  }
}

/** The widgets whose panel shows an error or is still loading. */
/**
 * The panels without their data yet: `waiting` (loading, or the service failed: a refresh may help) and `broken` (too
 * small for the widget, an unknown widget, or one that failed to draw: it won't).
 */
async function unfinishedWidgets(cdp: Cdp): Promise<{ waiting: string[]; broken: string[] }> {
  const { result } = await cdp.send("Runtime.evaluate", {
    expression: `({
      waiting: [...document.querySelectorAll('.panel[data-state="loading"], .panel[data-state="error"]')].map((p) => p.dataset.widget),
      broken: [...document.querySelectorAll('.panel:not([data-state="loading"], [data-state="error"], [data-state="ready"]), .panel:has(.panel-error)')]
        .map((p) => p.dataset.widget),
    })`,
    returnByValue: true,
  });
  return result.value as { waiting: string[]; broken: string[] };
}

/** Pictures in a grid of `columns`, each with a caption, on a transparent background, as one picture `width` wide. */
async function composite(cdp: Cdp, pictures: { data: string; caption: string }[], columns: number, width: number) {
  const html = `<!doctype html><html><body style="margin:0;background:transparent">
<div style="display:grid;grid-template-columns:repeat(${columns},1fr);gap:24px;align-items:end;width:${width}px;font:500 15px -apple-system,BlinkMacSystemFont,sans-serif;color:#8b8b8b;text-align:center">
${pictures.map((p) => `<figure style="margin:0"><img src="data:image/webp;base64,${p.data}" style="width:100%;border-radius:10px;display:block"><figcaption style="margin-top:8px">${p.caption}</figcaption></figure>`).join("\n")}
</div></body></html>`;
  await cdp.send("Emulation.setDeviceMetricsOverride", { width, height: 600, deviceScaleFactor: 1, mobile: false });
  await cdp.send("Page.navigate", { url: "about:blank" });
  const { frameTree } = await cdp.send("Page.getFrameTree");
  await cdp.send("Page.setDocumentContent", { frameId: frameTree.frame.id, html });
  await Bun.sleep(500);
  const { result } = await cdp.send("Runtime.evaluate", {
    expression: "document.body.scrollHeight",
    returnByValue: true,
  });
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height: result.value,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const { data } = await cdp.send("Page.captureScreenshot", { format: "webp", quality: 85 });
  await cdp.send("Emulation.setDefaultBackgroundColorOverride", {});
  return data as string;
}
