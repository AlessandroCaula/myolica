import type { AnyWidgetDefinition } from "../sdk";
import type { ServerDefinition } from "../sdk/server";

export interface ServerRegistryEntry {
  definition: AnyWidgetDefinition;
  server?: ServerDefinition<unknown, any, any>;
}

export { widgets } from "./registry.gen";
