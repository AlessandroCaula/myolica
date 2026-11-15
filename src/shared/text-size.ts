// The dashboard's text size (Settings → Appearance): one multiplier on the SDK's type scale, so every widget's text
// follows without the widgets doing anything. Layouts, cells and spacing keep their size.

export const TEXT_SIZES = ["small", "normal", "large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export const DEFAULT_TEXT_SIZE: TextSize = "normal";

/** How much each size multiplies the type scale by. */
export const TEXT_SCALE: Record<TextSize, number> = { small: 0.9, normal: 1, large: 1.15 };

export const isTextSize = (value: unknown): value is TextSize => TEXT_SIZES.includes(value as TextSize);
