// The API keys widgets declare, gathered by name: the server checks writes against them, the page lists them in
// Settings → API keys. Shared by both sides so they always agree on which keys exist.

import type { AnyWidgetDefinition, KeySpec } from "../sdk";

export interface DeclaredKey extends KeySpec {
  name: string;
  /** Titles of the widgets that use it: "Football". */
  usedBy: string[];
}

/** Every declared key, once per name (the first declaration describes it), sorted by service. */
export function declaredKeys(widgets: Readonly<Record<string, { definition: AnyWidgetDefinition }>>): DeclaredKey[] {
  const keys = new Map<string, DeclaredKey>();
  for (const { definition } of Object.values(widgets)) {
    for (const [name, spec] of Object.entries(definition.keys ?? {})) {
      const known = keys.get(name);
      if (known) known.usedBy.push(definition.title);
      else keys.set(name, { ...spec, name, usedBy: [definition.title] });
    }
  }
  return [...keys.values()].sort((a, b) => a.service.localeCompare(b.service));
}

/** A valid key: 1–512 visible characters, no spaces or line breaks (what a pasted key looks like, trimmed). */
export const isKeyValue = (value: unknown): value is string =>
  typeof value === "string" && /^[\x21-\x7e]{1,512}$/.test(value);
