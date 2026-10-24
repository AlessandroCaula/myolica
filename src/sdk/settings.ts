// Widget settings: a small declarative schema that gives widgets typed settings,
// defaults, and (later) an auto-generated settings form.

interface BaseSpec {
  label?: string;
  description?: string;
}

export type SettingSpec =
  | (BaseSpec & { type: "string"; default: string })
  | (BaseSpec & { type: "number"; default: number; min?: number; max?: number })
  | (BaseSpec & { type: "boolean"; default: boolean })
  | (BaseSpec & { type: "select"; default: string; options: readonly string[] });

export type SettingsSchema = Record<string, SettingSpec>;

type ValueOf<T extends SettingSpec> = T extends { type: "string" }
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
    out[key] = isValid(spec, value) ? value : spec.default;
  }
  return out as InferSettings<S>;
}

function isValid(spec: SettingSpec, value: unknown): boolean {
  switch (spec.type) {
    case "string":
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
  }
}

/**
 * A list setting: "DR: https://…; https://…; Apple: AAPL" → [{ name: "DR", value: "https://…" }, { value: "https://…" }, …].
 * Entries are separated by ";", an optional name comes before ": " (URLs and tickers like "EURDKK=X" never contain it).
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
