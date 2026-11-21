// The one way a layout's big number grows with its panel, so every widget does it alike (CONTRIBUTING → Look).

/** The type scale's steps (`--text-lg`, `.sdk-text-lg`), defined in src/sdk/styles.css. */
export type TypeStep = "xs" | "sm" | "md" | "base" | "lg" | "xl" | "2xl";

/**
 * A font size that grows with the panel: `cqh` % of its height or `cqw` % of its width, whichever is smaller,
 * never below `floor` from the type scale (so it follows the dashboard's text size). The floor is a size the
 * content still fits at with Large text: usually `lg` in a layout one cell tall, `xl` in a taller one. For a
 * layout's one big number: the rest of its text keeps its size.
 */
export function growingSize(floor: TypeStep, cqh: number, cqw: number): string {
  return `max(var(--text-${floor}), min(${+cqh.toFixed(2)}cqh, ${+cqw.toFixed(2)}cqw))`;
}
