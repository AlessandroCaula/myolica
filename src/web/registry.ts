import type { AnyWidgetDefinition } from "../sdk";

export interface WebRegistryEntry {
  definition: AnyWidgetDefinition;
  /** Whether the widget has a server.ts (and so needs data before it can render). */
  hasServer: boolean;
}

export { widgets } from "./registry.gen";
