import { EVENTS, type DashboardConfig } from "../shared/protocol";
import { loadConfig, saveConfig, watchConfig } from "./config";
import { EventHub } from "./events";
import { widgets } from "./registry";
import { Scheduler } from "./scheduler";
import { staticRoutes } from "./static";

const PORT = Number(process.env.PORT ?? 7777);
const isProduction = process.env.NODE_ENV === "production";
const knownTypes = new Set(Object.keys(widgets));

let config: DashboardConfig = await loadConfig(knownTypes);

// Development: Bun bundles the page on request, with live reload. Production: the page was prebuilt into
// dist/ and is served as plain files — bundling in-process would keep ~28 MB of the server's memory.
const pageRoutes: Record<string, Bun.HTMLBundle | (() => Response)> = isProduction
  ? await staticRoutes()
  : { "/": (await import("../web/index.html")).default };

// `bun --hot` re-runs this file on every save, but the previous run's timers, file watcher and open
// streams would keep running the old code. Stop them; open dashboards reconnect to the new run.
const hot = globalThis as { stopMyolica?: () => void };
hot.stopMyolica?.();

const hub = new EventHub((clients) => scheduler.setActive(clients > 0));
const scheduler = new Scheduler(widgets, (update) => hub.broadcast(EVENTS.update, update));
scheduler.sync(config);

const stopWatching = watchConfig(async () => {
  try {
    config = await loadConfig(knownTypes);
    scheduler.sync(config);
    hub.broadcast(EVENTS.layout, config);
    console.log("config reloaded");
  } catch (err) {
    console.error(`config not reloaded: ${err instanceof Error ? err.message : err}`);
  }
});

hot.stopMyolica = () => {
  stopWatching();
  scheduler.setActive(false);
  hub.close();
};

const server = Bun.serve({
  port: PORT,
  // Local only: the dashboard exposes system stats and (later) API keys.
  hostname: "127.0.0.1",
  development: !isProduction && { hmr: true, console: true },
  routes: {
    ...pageRoutes,
    "/api/events": (request, srv) => {
      srv.timeout(request, 0); // long-lived stream
      return hub.connect(request, (send) => {
        send(EVENTS.layout, config);
        for (const update of scheduler.snapshot()) send(EVENTS.update, update);
      });
    },
    // Saves the layout from the editor. The config watcher then reloads it and updates every dashboard.
    "/api/config": {
      PUT: async (request) => {
        // Only the dashboard's own page may save. Requiring JSON also makes a cross-site request need a
        // CORS preflight, which this server never approves.
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return new Response("Forbidden", { status: 403 });
        if (!request.headers.get("content-type")?.startsWith("application/json")) {
          return new Response("Expected JSON", { status: 415 });
        }
        try {
          await saveConfig(await request.json(), knownTypes);
          return new Response(null, { status: 204 });
        } catch (err) {
          return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
        }
      },
    },
  },
});

console.log(`myolica running at ${server.url}`);
