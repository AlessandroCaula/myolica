import { isValidSetting, resolveSettings, settingsOverrides } from "../sdk/settings";
import { messageOf } from "../shared/errors";
import { declaredKeys, isKeyValue } from "../shared/keys";
import { type DashboardConfig, EVENTS, type KeyStatus, type LayoutError } from "../shared/protocol";
import { CONFIG_FILE, loadConfig, saveConfig, watchConfig } from "./config";
import { withDemos } from "./demo";
import { EventHub } from "./events";
import { local, readWrite, refuseWrite } from "./guard";
import { imageResponse } from "./images";
import { widgets } from "./registry";
import { Scheduler } from "./scheduler";
import { Secrets } from "./secrets";
import { type PageRoute, staticRoutes } from "./static";
import { CONFIG_VERSION } from "./upgrade";
import { VERSION } from "./version";
import { shownWidgets, type View, viewOf } from "./views";

const PORT = Number(process.env.PORT ?? 7777);
const isProduction = process.env.NODE_ENV === "production";
const knownTypes = new Set(Object.keys(widgets));
/** The API keys widgets declare: the only names that can be read or saved. */
const keyNames = new Set(declaredKeys(widgets).map((key) => key.name));
const secrets = Secrets.besideLayout(CONFIG_FILE);
await secrets.load();

/** Stands in until a layout loads: no widgets, nothing saved. Its cell and gap are never used. */
const NO_LAYOUT: DashboardConfig = { version: CONFIG_VERSION, cell: { w: 1, h: 1 }, gap: 0, widgets: [], boards: [] };
let config = NO_LAYOUT;
/**
 * Why the layout file can't be used, while there's no good layout to show instead: the server still runs (with no
 * widgets) and dashboards show this instead of the grid, until the file is fixed or replaced. The file isn't touched.
 */
let layoutError: LayoutError | undefined;

// Development: Bun bundles the page on request, with live reload. Production: the page was prebuilt into
// dist/ and is served as plain files — bundling in-process would keep ~28 MB of the server's memory.
const pageRoutes: Record<string, Bun.HTMLBundle | PageRoute> = isProduction
  ? await staticRoutes()
  : { "/": (await import("../web/index.html")).default };

// `bun --hot` re-runs this file on every save, but the previous run's timers, file watcher and open
// streams would keep running the old code. Stop them; open dashboards reconnect to the new run.
const hot = globalThis as { stopMyolica?: () => void };
hot.stopMyolica?.();

// Run exactly the widgets the open dashboards show (none while no dashboard is open).
const hub = new EventHub<View>((views) => scheduler.show(shownWidgets(config, views)));
// Demo mode (`MYOLICA_DEMO=1`, see demo.ts): only `bun run readme` sets it, for the README's pictures.
const running = process.env.MYOLICA_DEMO === "1" ? withDemos(widgets, Date.now()) : widgets;
const scheduler = new Scheduler(running, (update) => hub.broadcast(EVENTS.update, update), secrets);

/**
 * Loads the layout file, at start and on every change: dashboards get the layout, or, while there's no good layout
 * to keep showing, why the file can't be used. A file that breaks while a good layout is shown changes nothing.
 */
async function reload() {
  try {
    config = await loadConfig(knownTypes);
    layoutError = undefined;
    scheduler.sync(config);
    scheduler.show(shownWidgets(config, hub.views()));
    hub.broadcast(EVENTS.layout, config);
    console.log("config loaded");
  } catch (err) {
    const reason = messageOf(err);
    console.error(`config not loaded: ${reason}`);
    if (config !== NO_LAYOUT) return;
    layoutError = { message: reason.charAt(0).toUpperCase() + reason.slice(1), file: CONFIG_FILE };
    hub.broadcast(EVENTS.layoutError, layoutError);
  }
}

await reload();
// In turn with saves: see `inTurn`.
const stopWatching = watchConfig(() => void inTurn(reload));

hot.stopMyolica = () => {
  stopWatching();
  scheduler.show(new Set());
  hub.close();
};

/** The save or reload running now, if any: the next one waits for it (see `inTurn`). */
let saving: Promise<unknown> = Promise.resolve();

/**
 * Runs `task` after the save or reload before it. Both set `config` after waiting on the file, so one running
 * alongside another could put an older layout back over a newer one.
 */
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const turn = saving.then(task);
  saving = turn.catch(() => undefined);
  return turn;
}

/**
 * Runs a save; validation errors go back to the page as `{ error }`. Saves run one at a time, and what was written
 * is the layout from now on, at once: a save arriving meanwhile builds on it, not on the layout before it (it would
 * undo this save). `write` reads `config` only when its turn comes, so read a request's body before calling this.
 * Dashboards still hear of it only through the watcher, which reloads the file a moment later.
 * Nothing is saved while the layout file can't be read: it would replace the user's file with an empty layout.
 */
function save(write: () => Promise<DashboardConfig>): Promise<Response> {
  return inTurn(() => saveNow(write));
}

async function saveNow(write: () => Promise<DashboardConfig>): Promise<Response> {
  if (layoutError)
    return Response.json({ error: "The layout file can't be read: fix or replace it first" }, { status: 409 });
  try {
    config = await write();
    return new Response(null, { status: 204 });
  } catch (err) {
    return Response.json({ error: messageOf(err) }, { status: 400 });
  }
}

const server = Bun.serve({
  port: PORT,
  // Local only: the dashboard exposes system stats and lets the page save API keys.
  hostname: "127.0.0.1",
  development: !isProduction && { hmr: true, console: true },
  routes: {
    ...pageRoutes,
    // Every /api route answers only requests addressed to this computer (`local`, see guard.ts).
    "/api/events": local((request: Request, srv: Bun.Server<undefined>) => {
      srv.timeout(request, 0); // long-lived stream
      const view = viewOf(new URL(request.url));
      return hub.connect(request, view, (send) => {
        if (layoutError) return send(EVENTS.layoutError, layoutError);
        send(EVENTS.layout, config);
        // The latest data of the widgets this dashboard shows, so it doesn't start empty.
        const shown = shownWidgets(config, [view]);
        for (const update of scheduler.snapshot()) if (shown.has(update.id)) send(EVENTS.update, update);
      });
    }),
    // Remote images a widget handed out (see proxyImage).
    "/api/images/:id": local((request: Bun.BunRequest<"/api/images/:id">) => imageResponse(request.params.id)),
    // Both writes save the layout file; the config watcher then reloads it and updates every dashboard.
    // Saves the whole layout from the editor.
    "/api/config": {
      PUT: local(async (request) => {
        const read = await readWrite(request);
        return read instanceof Response ? read : save(async () => saveConfig(read.body, knownTypes));
      }),
    },
    // Changes some settings of one widget, from inside its panel (e.g. a note's text).
    "/api/widgets/:id/settings": {
      PATCH: local(async (request: Bun.BunRequest<"/api/widgets/:id/settings">) => {
        // The body is read before the save's turn: the save itself only works on the layout as it is then.
        const read = await readWrite(request);
        if (read instanceof Response) return read;
        const patch = read.body as Record<string, unknown> | null;
        return save(async () => {
          const instance = config.widgets.find((w) => w.id === request.params.id);
          if (!instance) throw new Error(`No widget "${request.params.id}"`);
          const schema = widgets[instance.type]?.definition.settings ?? {};
          for (const [key, value] of Object.entries(patch ?? {})) {
            const spec = schema[key];
            if (!spec || !isValidSetting(spec, value)) throw new Error(`Invalid setting "${key}"`);
          }
          const settings = settingsOverrides(schema, { ...resolveSettings(schema, instance.settings), ...patch });
          const updated = config.widgets.map((w) => (w === instance ? { ...w, settings } : w));
          return saveConfig({ ...config, widgets: updated }, knownTypes);
        });
      }),
    },
    // Myolica's version, for Settings.
    "/api/version": { GET: local(() => Response.json({ version: VERSION })) },
    // Whether each API key is set (never the keys themselves), for Settings → API keys.
    "/api/keys": {
      GET: local(() => {
        const status: Record<string, KeyStatus> = Object.fromEntries(
          [...keyNames].map((name) => [name, secrets.status(name)]),
        );
        return Response.json(status);
      }),
    },
    // Saves an API key (`{ "value": "…" }`), or removes it (`{ "value": null }`); the widgets using it update at once.
    "/api/keys/:name": {
      PUT: local(async (request: Bun.BunRequest<"/api/keys/:name">) => {
        const read = await readWrite(request);
        if (read instanceof Response) return read;
        const { name } = request.params;
        if (!keyNames.has(name))
          return Response.json({ error: `No widget uses a key called "${name}"` }, { status: 404 });
        const body = read.body as { value?: unknown } | null;
        const key = typeof body?.value === "string" ? body.value.trim() : body?.value;
        if (key !== null && !isKeyValue(key)) {
          return Response.json(
            { error: "That doesn't look like a key: paste it without spaces or line breaks" },
            { status: 400 },
          );
        }
        try {
          await secrets.set(name, key);
        } catch (err) {
          return Response.json({ error: `Couldn't save the key: ${messageOf(err)}` }, { status: 500 });
        }
        scheduler.rerunUsing(name);
        return new Response(null, { status: 204 });
      }),
    },
    // "Refresh now" from a widget's settings: runs it at once and answers when the run ends, so the page can say
    // how it went even when the data hadn't changed (which sends no update). The new data arrives like any update.
    "/api/widgets/:id/refresh": {
      POST: local(async (request: Bun.BunRequest<"/api/widgets/:id/refresh">, srv: Bun.Server<undefined>) => {
        const refused = refuseWrite(request);
        if (refused) return refused;
        const run = scheduler.refresh(request.params.id);
        if (typeof run === "string") return Response.json({ error: run }, { status: 409 });
        // The run may take longer than Bun's idle limit (10 s) allows a quiet request; it answers in the end.
        srv.timeout(request, 0);
        const end = await run;
        if ("error" in end) return Response.json({ error: end.error }, { status: 502 });
        return new Response(null, { status: "running" in end ? 202 : 204 });
      }),
    },
  },
});

console.log(`myolica running at ${server.url}`);
