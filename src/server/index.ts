import { isValidSetting, resolveSettings, settingsOverrides } from "../sdk/settings";
import { messageOf } from "../shared/errors";
import { EVENTS, type DashboardConfig } from "../shared/protocol";
import { loadConfig, saveConfig, watchConfig } from "./config";
import { EventHub } from "./events";
import { local, refuseWrite } from "./guard";
import { imageResponse } from "./images";
import { widgets } from "./registry";
import { Scheduler } from "./scheduler";
import { staticRoutes, type PageRoute } from "./static";
import { shownWidgets, viewOf, type View } from "./views";

const PORT = Number(process.env.PORT ?? 7777);
const isProduction = process.env.NODE_ENV === "production";
const knownTypes = new Set(Object.keys(widgets));

let config: DashboardConfig = await loadConfig(knownTypes);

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
const scheduler = new Scheduler(widgets, (update) => hub.broadcast(EVENTS.update, update));
scheduler.sync(config);

const stopWatching = watchConfig(async () => {
  try {
    config = await loadConfig(knownTypes);
    scheduler.sync(config);
    scheduler.show(shownWidgets(config, hub.views()));
    hub.broadcast(EVENTS.layout, config);
    console.log("config reloaded");
  } catch (err) {
    console.error(`config not reloaded: ${messageOf(err)}`);
  }
});

hot.stopMyolica = () => {
  stopWatching();
  scheduler.show(new Set());
  hub.close();
};

/**
 * Runs a save; validation errors go back to the page as `{ error }`. What was written is the layout from now on,
 * at once: the watcher reloads it only a moment later, and a save arriving meanwhile must build on this one, not
 * on the layout before it (it would undo this save). Dashboards still hear of it only through the watcher.
 */
async function save(write: () => Promise<DashboardConfig>): Promise<Response> {
  try {
    config = await write();
    return new Response(null, { status: 204 });
  } catch (err) {
    return Response.json({ error: messageOf(err) }, { status: 400 });
  }
}

const server = Bun.serve({
  port: PORT,
  // Local only: the dashboard exposes system stats and (later) API keys.
  hostname: "127.0.0.1",
  development: !isProduction && { hmr: true, console: true },
  routes: {
    ...pageRoutes,
    // Every /api route answers only requests addressed to this computer (`local`, see guard.ts).
    "/api/events": local((request: Request, srv: Bun.Server<undefined>) => {
      srv.timeout(request, 0); // long-lived stream
      const view = viewOf(new URL(request.url));
      return hub.connect(request, view, (send) => {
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
      PUT: local(async (request) => refuseWrite(request) ?? save(async () => saveConfig(await request.json(), knownTypes))),
    },
    // Changes some settings of one widget, from inside its panel (e.g. a note's text).
    "/api/widgets/:id/settings": {
      PATCH: local(async (request: Bun.BunRequest<"/api/widgets/:id/settings">) =>
        refuseWrite(request) ??
        save(async () => {
          const instance = config.widgets.find((w) => w.id === request.params.id);
          if (!instance) throw new Error(`No widget "${request.params.id}"`);
          const schema = widgets[instance.type]?.definition.settings ?? {};
          const patch = (await request.json()) as Record<string, unknown>;
          for (const [key, value] of Object.entries(patch ?? {})) {
            const spec = schema[key];
            if (!spec || !isValidSetting(spec, value)) throw new Error(`Invalid setting "${key}"`);
          }
          const settings = settingsOverrides(schema, { ...resolveSettings(schema, instance.settings), ...patch });
          const updated = config.widgets.map((w) => (w === instance ? { ...w, settings } : w));
          return saveConfig({ ...config, widgets: updated }, knownTypes);
        })),
    },
    // "Refresh now" from a widget's settings: runs it at once; the new data arrives like any update.
    "/api/widgets/:id/refresh": {
      POST: local((request: Bun.BunRequest<"/api/widgets/:id/refresh">) => {
        const refused = refuseWrite(request);
        if (refused) return refused;
        const problem = scheduler.refresh(request.params.id);
        return problem ? Response.json({ error: problem }, { status: 409 }) : new Response(null, { status: 202 });
      }),
    },
  },
});

console.log(`myolica running at ${server.url}`);
