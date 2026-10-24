// The page's two writes to the server. Both are JSON requests from the page's own origin, which is what the
// server requires of every write (see src/server/index.ts).

import type { DashboardConfig } from "../shared/protocol";

async function send(url: string, method: "PUT" | "PATCH", body: unknown): Promise<void> {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (response.ok) return;
  const error = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
  throw new Error(error?.error ?? `Saving failed (${response.status})`);
}

/** Saves the whole layout (edit mode). Throws with the server's validation message when it's rejected. */
export const saveLayout = (config: DashboardConfig) => send("/api/config", "PUT", config);

/** Changes some of one widget's settings (a widget saving from inside its panel, e.g. a note's text). */
export const saveSettings = (id: string, patch: Record<string, unknown>) =>
  send(`/api/widgets/${encodeURIComponent(id)}/settings`, "PATCH", patch);
