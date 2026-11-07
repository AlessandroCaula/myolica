// The layout file's format version, and the steps that bring an older file up to date. Files can outlive the app
// that wrote them (copies, exports, a user who updates after a year), so a format change must convert them, not
// break them. Version 1 is the format of the first public release: changes before it need no step.

/** Turns a layout of one version into the next. Receives the file's raw JSON (not yet checked). */
type Step = (layout: Record<string, unknown>) => Record<string, unknown>;

/** `STEPS[0]` turns version 1 into 2, `STEPS[1]` 2 into 3, … Empty until a format change after the first release. */
const STEPS: readonly Step[] = [];

/** The version this app writes and reads. */
export const CONFIG_VERSION = STEPS.length + 1;

/**
 * The layout brought to `CONFIG_VERSION`, with the version it had (files without one are version 1). A layout from
 * a newer app is refused: converting it back could lose what that app saved.
 */
export function upgradeConfig(raw: unknown, steps: readonly Step[] = STEPS): { layout: unknown; from: number } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { layout: raw, from: steps.length + 1 };
  const current = steps.length + 1;
  const { version = 1 } = raw as { version?: unknown };
  if (!Number.isInteger(version) || (version as number) < 1) throw new Error("config: `version` must be a whole number from 1");
  const from = version as number;
  if (from > current) {
    throw new Error(`config: made by a newer Myolica (layout version ${from}, this one reads up to ${current}): update the app`);
  }
  const layout = steps.slice(from - 1).reduce((older, step) => step(older), raw as Record<string, unknown>);
  return { layout: { ...layout, version: current }, from };
}
