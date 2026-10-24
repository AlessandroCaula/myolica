// Widget SDK — browser side. Everything a widget's `widget.tsx` needs.
// Must stay free of server-only code: this module ends up in the browser bundle.

import type { ComponentType } from "react";
import type { InferSettings, SettingsSchema } from "./settings";
import type { GridSize, PanelSize } from "./size";

export * from "./components";
export * from "./format";
export * from "./hooks";
export { defineSettings, type InferSettings, type SettingSpec, type SettingsSchema } from "./settings";
export { atLeast, type GridSize, type PanelSize, type Shape, type Tier } from "./size";

export interface WidgetProps<D = undefined, S extends SettingsSchema = {}> {
  /** Latest result of the widget's `server.ts`. Always present (the host shows a loader until then). */
  data: D;
  settings: InferSettings<S>;
  /** The panel's real size: pixels, tier (xs/s/m/l) and shape (wide/square/tall). Show more or less based on it. */
  size: PanelSize;
}

export interface WidgetDefinition<D = undefined, S extends SettingsSchema = {}> {
  title: string;
  description?: string;
  /** Size in grid cells when added to a board. */
  defaultSize: GridSize;
  /** Smallest size (in cells) the editor allows. */
  minSize?: GridSize;
  /** Largest size (in cells) the editor allows. */
  maxSize?: GridSize;
  /** Show the panel title bar. Defaults to true. */
  chrome?: boolean;
  settings?: S;
  Component: ComponentType<WidgetProps<D, S>>;
}

/** Type-erased definition, used by the host's widget registry. */
export type AnyWidgetDefinition = WidgetDefinition<any, any>;

/**
 * Declare a widget. `D` is the data type returned by the widget's server part
 * (export it from `server.ts` with `DataOf`), `S` is `typeof settings`.
 */
export function defineWidget<D = undefined, S extends SettingsSchema = {}>(
  definition: WidgetDefinition<D, S>,
): WidgetDefinition<D, S> {
  return definition;
}
