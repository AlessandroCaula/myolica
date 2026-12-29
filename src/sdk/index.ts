// Widget SDK — browser side. Everything a widget's `widget.tsx` needs.
// Must stay free of server-only code: this module ends up in the browser bundle.

import type { ComponentType } from "react";
import type { InferSettings, SettingsSchema } from "./settings";
import type { PanelSize, SizeMap } from "./size";

export { messageOf } from "../shared/errors";
export * from "./components";
export * from "./format";
export * from "./grow";
export * from "./hooks";
export * from "./metric";
export * from "./quotes";
export {
  defineSettings,
  type InferSettings,
  parseNamedList,
  type SettingSpec,
  type SettingsSchema,
  timeZoneCity,
} from "./settings";
export { type GridSize, type PanelSize, SIZES, type SizeMap } from "./size";
export { tip } from "./tooltip";

export interface WidgetProps<D = undefined, S extends SettingsSchema = {}, Z extends SizeMap = SizeMap> {
  /** Latest result of the widget's `server.ts`. Always present (the host shows a loader until then). */
  data: D;
  settings: InferSettings<S>;
  /** Which of the widget's layouts to show (`size.name`), and the panel's size in cells. */
  size: PanelSize<keyof Z & string>;
  /**
   * Saves some of this instance's settings from inside the widget (e.g. text typed into a note), for every
   * screen showing the dashboard. The new values come back as `settings` once saved. Rejects if invalid.
   */
  updateSettings: (patch: Partial<InferSettings<S>>) => Promise<void>;
}

/**
 * An API key a widget can use, declared by its name (the same name works in `.env`, e.g. `FOOTBALL_DATA_KEY`).
 * One key per service, shared by every widget that declares it: the user enters it once, in Settings → API keys.
 */
export interface KeySpec {
  /** The service it's for: "football-data.org". */
  service: string;
  /** What it gives, for Settings: "Better football data: results, fixtures and league tables". */
  purpose: string;
  /** Where to get one (http(s)): "https://www.football-data.org/client/register". */
  signup: string;
  /** The widget can't work without it (it's not just better with it): Settings says so. */
  required?: boolean;
  /** Only used with these settings, e.g. `{ service: "Codeberg" }`: with others, a widget's settings don't ask for it. */
  onlyWith?: Record<string, unknown>;
}

export interface WidgetDefinition<D = undefined, S extends SettingsSchema = {}, Z extends SizeMap = SizeMap> {
  title: string;
  /** One short line for the Add widget list: what it shows, e.g. "Prices and today's change of stocks and funds". */
  description?: string;
  /** Where the data comes from, shown as "Data: …" in the Add widget list, e.g. "Yahoo Finance", "This computer". */
  source?: string;
  /** The widget's layouts, in cells (see `SIZES` for ready-made sets). The smallest is its minimum size. */
  sizes: Z;
  /** The layout new instances start at. */
  defaultSize: keyof Z & string;
  /** Shown as a card (title bar + background) unless the instance overrides it. Defaults to true. */
  card?: boolean;
  settings?: S;
  /** API keys its server part can read with `ctx.secret(name)`, by name. */
  keys?: Record<string, KeySpec>;
  Component: ComponentType<WidgetProps<D, S, Z>>;
}

/** Type-erased definition, used by the host's widget registry (its `sizes` stay typed for layout math). */
// biome-ignore lint/suspicious/noExplicitAny: the type-erased registry holds every widget, whatever its data, settings and layouts
export type AnyWidgetDefinition = Omit<WidgetDefinition<any, any, any>, "sizes"> & { sizes: SizeMap };

/**
 * Declare a widget: `export default defineWidget<MyData>()({ ... })`. You name only the data type
 * (exported by your server.ts); the settings and layout names are inferred from the object.
 * TypeScript can't mix a given type with inferred ones in one call — hence the extra `()`.
 */
export function defineWidget<D = undefined>() {
  return <S extends SettingsSchema = {}, Z extends SizeMap = SizeMap>(
    definition: WidgetDefinition<D, S, Z>,
  ): WidgetDefinition<D, S, Z> => definition;
}
