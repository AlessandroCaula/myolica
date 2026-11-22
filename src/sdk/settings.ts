// Widget settings: a small declarative schema that gives widgets typed settings,
// defaults, and an auto-generated settings form.

interface BaseSpec {
  label?: string;
  /**
   * Help under the field, in this order: what to enter (for lists: what one item is, + `Click the name on the widget
   * to switch.` when it can); notes; last, `Example: "…".`
   */
  description?: string;
  /**
   * Saved like any setting but not in the settings form: the widget edits it itself (a note's text). It's the
   * widget's content, so it isn't remembered for the next widget of the type when this one is removed.
   */
  hidden?: boolean;
}

export type SettingSpec =
  | (BaseSpec & { type: "string"; default: string })
  | (BaseSpec & { type: "number"; default: number; min?: number; max?: number })
  | (BaseSpec & { type: "boolean"; default: boolean })
  | (BaseSpec & {
      type: "select";
      default: string;
      options: readonly string[];
      /** How an option reads in the dropdown, when its value is a code: "USD" → "USD · US dollar". */
      optionLabel?: (value: string) => string;
    })
  | (BaseSpec & {
      /** Several items, edited as one row each. Saved as text, "Name: value; value": read it with `parseNamedList`. */
      type: "list";
      default: string;
      /** What one item is, for the "+ Add …" button: "feed". */
      item: string;
      /** Each row also gets an optional name, which the widget shows instead of the value. */
      named?: boolean;
      /** A sample value, shown greyed in an empty row. */
      placeholder?: string;
      /** When given, each row is a dropdown of these values (each used once) instead of a text box. */
      options?: readonly string[];
      /** How an option reads in the dropdown, as for `select`. */
      optionLabel?: (value: string) => string;
    })
  | (BaseSpec & {
      /** A time zone ("Europe/Rome"), picked from a list; "" (the default) is this computer's. */
      type: "timeZone";
      default: "";
    });

export type SettingsSchema = Record<string, SettingSpec>;

type ValueOf<T extends SettingSpec> = T extends { type: "string" | "list" | "timeZone" }
  ? string
  : T extends { type: "number" }
    ? number
    : T extends { type: "boolean" }
      ? boolean
      : T extends { type: "select"; options: readonly (infer O)[] }
        ? O
        : never;

export type InferSettings<S extends SettingsSchema> = {
  [K in keyof S]: ValueOf<S[K]>;
};

/** Identity helper that keeps the schema's literal types for `InferSettings`. */
export function defineSettings<const S extends SettingsSchema>(schema: S): S {
  return schema;
}

/** Defaults from the schema, overridden by valid values from the instance config. */
export function resolveSettings<S extends SettingsSchema>(
  schema: S | undefined,
  overrides: Record<string, unknown> | undefined,
): InferSettings<S> {
  const out: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(schema ?? {})) {
    const value = overrides?.[key];
    out[key] = isValidSetting(spec, value) ? value : spec.default;
  }
  return out as InferSettings<S>;
}

/** Whether `value` fits the setting's type (and range, for numbers). */
export function isValidSetting(spec: SettingSpec, value: unknown): boolean {
  switch (spec.type) {
    case "string":
    case "list":
      return typeof value === "string";
    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        (spec.min === undefined || value >= spec.min) &&
        (spec.max === undefined || value <= spec.max)
      );
    case "boolean":
      return typeof value === "boolean";
    case "select":
      return typeof value === "string" && spec.options.includes(value);
    case "timeZone":
      return typeof value === "string" && (value === "" || isTimeZone(value));
  }
}

/** Whether this runtime knows the time zone (an unknown one, like "Europe", falls back to the default). */
function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** Whether a time zone is a place ("Europe/Berlin"), not "UTC" or "Etc/GMT+2". */
export const isPlaceZone = (timeZone: string) => /^[A-Za-z]+\/[\w/+-]+$/.test(timeZone) && !timeZone.startsWith("Etc/");

/** "America/Argentina/Buenos_Aires" → "Buenos Aires": the city a time zone is named after. */
export function timeZoneCity(name: string): string {
  return (name.split("/").pop() ?? name).replace(/_/g, " ");
}

/**
 * The settings worth storing: only values that differ from the defaults, so the layout file stays short
 * and a widget's improved defaults reach everyone who never changed that setting.
 */
export function settingsOverrides(
  schema: SettingsSchema,
  values: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const overrides = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== schema[key]?.default));
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}

/** The settings a removed widget leaves for the next one of its type: all but its content (`hidden` ones). */
export function rememberedPart(
  schema: SettingsSchema | undefined,
  values: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const kept = Object.fromEntries(Object.entries(values).filter(([key]) => !schema?.[key]?.hidden));
  return Object.keys(kept).length > 0 ? kept : undefined;
}

/**
 * A list setting: "DR: https://…; https://…; Apple: AAPL" → [{ name: "DR", value: "https://…" }, { value: "https://…" }, …].
 * Entries are separated by ";", an optional name comes before ": " (URLs and tickers like "EURUSD=X" never contain it).
 */
export function parseNamedList(text: string): { name?: string; value: string }[] {
  return text
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf(": ");
      return at > 0 ? { name: part.slice(0, at).trim(), value: part.slice(at + 2).trim() } : { value: part };
    });
}

/** `text` without what matches `split` (it would split the item), and without doubled spaces. */
const clean = (text: string, split: RegExp) => text.replace(split, " ").replace(/\s+/g, " ").trim();

/** The reverse of `parseNamedList`, for the settings form. Empty values are dropped; ";" and ": " are taken out of
 * the parts, where they would split them. */
export function formatNamedList(items: readonly { name?: string; value: string }[]): string {
  return items
    .map(({ name = "", value }) => ({ name: clean(name, /;|: /g), value: clean(value, /;/g) }))
    .filter(({ value }) => value)
    .map(({ name, value }) => (name ? `${name}: ${value}` : value))
    .join("; ");
}
