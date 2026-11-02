// Applies the dashboard's theme to the page: the CSS reads `data-theme` on <html> (src/web/styles.css).

import { DEFAULT_THEME, THEMES, type Theme } from "../shared/protocol";
import { readStored, store } from "./storage";

const KEY = "myolica-theme";
const systemLight = matchMedia("(prefers-color-scheme: light)");

let chosen: Theme = DEFAULT_THEME;

/** "system" shows Light or Dark, as the system's appearance is. */
function paint() {
  document.documentElement.dataset.theme = chosen === "system" ? (systemLight.matches ? "light" : "dark") : chosen;
}

/** Shows the page in `theme`, and remembers it for the next start. "system" follows the system's appearance. */
export function setTheme(theme: Theme) {
  chosen = theme;
  store(KEY, theme);
  paint();
}

/**
 * Shows the theme this browser last used, before the layout (which has the theme) arrives: a light dashboard
 * doesn't open dark first. Then follows the system's appearance while the theme is "system".
 */
export function startTheme() {
  const remembered = readStored(KEY);
  chosen = THEMES.find((theme) => theme === remembered) ?? DEFAULT_THEME;
  paint();
  systemLight.addEventListener("change", () => {
    if (chosen === "system") paint();
  });
}
