import type { AnyWidgetDefinition } from "../sdk";
import type { ServerDefinition } from "../sdk/server";

export interface ServerRegistryEntry {
  definition: AnyWidgetDefinition;
  // biome-ignore lint/suspicious/noExplicitAny: the type-erased registry holds every widget's server part, whatever its settings and state
  server?: ServerDefinition<unknown, any, any>;
}

export { widgets } from "./registry.gen";
