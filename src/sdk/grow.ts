// The one way a layout's big number grows with its panel, so every widget does it alike (CONTRIBUTING → Look).

/** The type scale's steps (`--text-lg`, `.sdk-text-lg`), defined in src/sdk/styles.css. */
export type TypeStep = "xs" | "sm" | "md" | "base" | "lg" | "xl" | "2xl";

/**
 * A font size that grows with the panel: `height` % of its height or `width` % of its width, whichever is smaller,
 * never below `floor` from the type scale (so it follows the dashboard's text size). The floor is a size the
 * content still fits at with Large text: usually `lg` in a layout one cell tall, `xl` in a taller one. For a
 * layout's one big number: the rest of its text keeps its size.
 */
export function growingSize(floor: TypeStep, height: number, width: number): string {
  return `max(var(--text-${floor}), min(${+height.toFixed(2)}cqh, ${+width.toFixed(2)}cqw))`;
}
