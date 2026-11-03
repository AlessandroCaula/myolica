// The page's writes to the server. All are JSON requests from the page's own origin, which is what the
// server requires of every write (see src/server/index.ts).

import type { DashboardConfig } from "../shared/protocol";

async function send(url: string, method: "PUT" | "PATCH" | "POST", body: unknown): Promise<void> {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    // The browser's own message ("Failed to fetch") doesn't say what failed.
    .catch(() => Promise.reject(new Error("Can't reach the Myolica server")));
  if (response.ok) return;
  const error = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
  throw new Error(error?.error ?? `The server answered ${response.status}`);
}

/** Saves the whole layout (edit mode). Throws with the server's validation message when it's rejected. */
export const saveLayout = (config: DashboardConfig) => send("/api/config", "PUT", config);

/** Replaces the layout with one read from a file: unchecked here, the server validates it like any save. */
export const importLayout = (layout: unknown) => send("/api/config", "PUT", layout);

/** Changes some of one widget's settings (a widget saving from inside its panel, e.g. a note's text). */
export const saveSettings = (id: string, patch: Record<string, unknown>) =>
  send(`/api/widgets/${encodeURIComponent(id)}/settings`, "PATCH", patch);

/** Runs one widget's server part now ("Refresh now"); its new data then arrives like any update. */
export const refreshWidget = (id: string) => send(`/api/widgets/${encodeURIComponent(id)}/refresh`, "POST", {});
