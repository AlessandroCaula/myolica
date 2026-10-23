import index from "../web/index.html";
import { EVENTS, type DashboardConfig } from "../shared/protocol";
import { loadConfig, watchConfig } from "./config";
import { EventHub } from "./events";
import { widgets } from "./registry";
import { Scheduler } from "./scheduler";

const PORT = Number(process.env.PORT ?? 7777);
const isProduction = process.env.NODE_ENV === "production";
const knownTypes = new Set(Object.keys(widgets));

let config: DashboardConfig = await loadConfig(knownTypes);

const hub = new EventHub((clients) => scheduler.setActive(clients > 0));
const scheduler = new Scheduler(widgets, (update) => hub.broadcast(EVENTS.update, update));
scheduler.sync(config);

watchConfig(async () => {
  try {
    config = await loadConfig(knownTypes);
    scheduler.sync(config);
    hub.broadcast(EVENTS.layout, config);
    console.log("config reloaded");
  } catch (err) {
    console.error(`config not reloaded: ${err instanceof Error ? err.message : err}`);
  }
});

const server = Bun.serve({
  port: PORT,
  // Local only: the dashboard exposes system stats and (later) API keys.
  hostname: "127.0.0.1",
  development: !isProduction && { hmr: true, console: true },
  routes: {
    "/": index,
    "/api/events": (request, srv) => {
      srv.timeout(request, 0); // long-lived stream
      return hub.connect(request, (send) => {
        send(EVENTS.layout, config);
        for (const update of scheduler.snapshot()) send(EVENTS.update, update);
      });
    },
  },
});

console.log(`myolica running at ${server.url}`);
