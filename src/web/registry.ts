import type { AnyWidgetDefinition } from "../sdk";
import type { ServerDefinition } from "../sdk/server";

export interface WebRegistryEntry {
  definition: AnyWidgetDefinition;
  /**
   * Present when the widget has a server.ts (and so needs data before it can render): its update
   * intervals, copied at generation time so the browser never imports server code.
   */
  server?: Pick<ServerDefinition<unknown>, "interval" | "minInterval">;
}

export { widgets } from "./registry.gen";
