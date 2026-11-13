// The dashboard's themes: the built-in ones (their colours are in src/web/styles.css) and the user's own, saved
// in the layout file. Shared by the server (validating the file) and the page (showing a theme, the Settings form).

/** Built-in themes, in the order Settings lists them. "system" shows Light or Dark, as the system's appearance is. */
export const THEMES = [
  "dark",
  "light",
  "sand",
  "clay",
  "night",
  "dusk",
  "espresso",
  "gipapi-lite",
  "gipapi-dark",
  "system",
] as const;
export type BuiltInTheme = (typeof THEMES)[number];
/** The theme when the layout file names none. */
export const DEFAULT_THEME: BuiltInTheme = "dark";

/** A user's theme keeps its id when it's renamed. */
export type CustomThemeId = `custom-${number}`;
export type ThemeId = BuiltInTheme | CustomThemeId;

/**
 * The colours a user's theme sets, named as the CSS variables they set (`--bg`, …). The others (secondary text,
 * faint text, borders) are mixed from these in src/web/styles.css.
 */
export const CUSTOM_COLORS = ["bg", "panel", "text", "info", "ok", "warn", "crit", "accent"] as const;
export type CustomColor = (typeof CUSTOM_COLORS)[number];
export type CustomColors = Record<CustomColor, string>;

export interface CustomTheme {
  id: CustomThemeId;
  name: string;
  colors: CustomColors;
}

export const MAX_THEME_NAME = 40;

export const isBuiltInTheme = (value: unknown): value is BuiltInTheme => THEMES.some((theme) => theme === value);

export const isCustomThemeId = (value: unknown): value is CustomThemeId =>
  typeof value === "string" && /^custom-\d+$/.test(value);

/** Only "#rrggbb" values: the colours go into the page's styles, where anything else (`url(…)`) could load things. */
export function isCustomColors(value: unknown): value is CustomColors {
  if (typeof value !== "object" || value === null) return false;
  const colors = value as Record<string, unknown>;
  return CUSTOM_COLORS.every((name) => typeof colors[name] === "string" && /^#[0-9a-f]{6}$/i.test(colors[name]));
}
