// Shows the dashboard's theme. A built-in theme is a `data-theme` value that src/web/styles.css has colours for;
// a user's theme sets its colours on <html> itself, and data-theme="custom" mixes the rest from them.

import { readStored, store } from "../sdk/storage";
import type { DashboardSettings } from "../shared/protocol";
import {
  type BuiltInTheme,
  CUSTOM_COLORS,
  type CustomColors,
  DEFAULT_THEME,
  isBuiltInTheme,
  isCustomColors,
} from "../shared/themes";
import { isDark, parseHex } from "./colors";

/** What's on screen: a built-in theme, or a user's theme's colours. */
type Look = BuiltInTheme | CustomColors;

const KEY = "myolica-theme";
const systemLight = matchMedia("(prefers-color-scheme: light)");

let shown: Look = DEFAULT_THEME;

function paint(look: Look) {
  const root = document.documentElement;
  for (const name of CUSTOM_COLORS) root.style.removeProperty(`--${name}`);
  root.style.colorScheme = "";
  if (typeof look === "string") {
    root.dataset.theme = look === "system" ? (systemLight.matches ? "light" : "dark") : look;
    return;
  }
  root.dataset.theme = "custom";
  for (const name of CUSTOM_COLORS) root.style.setProperty(`--${name}`, look[name]);
  // Native controls (checkboxes, scrollbars) light or dark to match.
  root.style.colorScheme = isDark(look.bg) ? "dark" : "light";
}

/** The look a layout's settings choose; a theme that no longer exists shows the default. */
function lookOf(settings: DashboardSettings | undefined): Look {
  const theme = settings?.theme ?? DEFAULT_THEME;
  if (isBuiltInTheme(theme)) return theme;
  return settings?.themes?.find((custom) => custom.id === theme)?.colors ?? DEFAULT_THEME;
}

/** Myolica.app's bridge (app/macos/main.swift); a browser doesn't have it. */
type AppBridge = { webkit?: { messageHandlers?: { theme?: { postMessage(colors: unknown): void } } } };

/** Tells Myolica.app the colours on screen, so its window and "Starting…" page open in this theme next time. */
function tellApp() {
  const app = (window as Window & AppBridge).webkit?.messageHandlers?.theme;
  if (!app) return;
  const style = getComputedStyle(document.documentElement);
  // "rgb(243, 241, 237)" → [243, 241, 237]
  const rgb = (color: string) => color.match(/\d+/g)?.slice(0, 3).map(Number);
  app.postMessage({ background: rgb(style.backgroundColor), text: rgb(style.color) });
}

/** Shows the theme the layout's settings choose, and remembers it for the next start. */
export function showTheme(settings: DashboardSettings | undefined) {
  shown = lookOf(settings);
  store(KEY, shown);
  paint(shown);
  tellApp();
}

/** Shows colours without saving or remembering them: a colour while it's being picked. */
export const previewColors = (colors: CustomColors) => paint(colors);

/** The colours on screen now, to start a new theme from (full "#rrggbb", though the built styles shorten some). */
export function shownColors(): CustomColors {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => parseHex(style.getPropertyValue(`--${name}`)) ?? "";
  const colors = Object.fromEntries(CUSTOM_COLORS.map((name) => [name, read(name)]));
  if (!isCustomColors(colors)) throw new Error("This theme's colours can't be copied");
  return colors;
}

function remembered(): Look {
  const value = readStored(KEY);
  return isBuiltInTheme(value) || isCustomColors(value) ? value : DEFAULT_THEME;
}

/**
 * Shows the theme this browser last used, before the layout (which has the theme) arrives: a light dashboard
 * doesn't open dark first. Then follows the system's appearance while the theme is "system".
 */
export function startTheme() {
  shown = remembered();
  paint(shown);
  systemLight.addEventListener("change", () => {
    if (shown !== "system") return;
    paint(shown);
    tellApp();
  });
}
