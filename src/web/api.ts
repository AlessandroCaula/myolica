// The page's requests to the server. Writes are JSON requests from the page's own origin, which is what the
// server requires of every write (see src/server/index.ts).

import type { DashboardConfig, KeyStatus } from "../shared/protocol";
import { trackSave } from "./menu";

/** A request to this server: its response when it worked, otherwise an error with the server's reason. */
async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init)
    // The browser's own message ("Failed to fetch") doesn't say what failed.
    .catch(() => Promise.reject(new Error("Can't reach the Myolica server")));
  if (response.ok) return response;
  const error = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
  throw new Error(error?.error ?? `The server answered ${response.status}`);
}

/** Every write: counted while on its way, so Myolica.app doesn't let go of the page before it has gone out. */
async function send(url: string, method: "PUT" | "PATCH" | "POST", body: unknown): Promise<void> {
  await trackSave(
    request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  );
}

/** Saves the whole layout (edit mode). Throws with the server's validation message when it's rejected. */
export const saveLayout = (config: DashboardConfig) => send("/api/config", "PUT", config);

/** Replaces the layout with one read from a file: unchecked here, the server validates it like any save. */
export const importLayout = (layout: unknown) => send("/api/config", "PUT", layout);

/** Changes some of one widget's settings (a widget saving from inside its panel, e.g. a note's text). */
export const saveSettings = (id: string, patch: Record<string, unknown>) =>
  send(`/api/widgets/${encodeURIComponent(id)}/settings`, "PATCH", patch);

/** Each API key's status, by name. The keys themselves never come back from the server. */
export async function loadKeyStatus(): Promise<Record<string, KeyStatus>> {
  return (await (await request("/api/keys")).json()) as Record<string, KeyStatus>;
}

/** Myolica's version, e.g. "1.0.0". */
export async function loadVersion(): Promise<string> {
  return ((await (await request("/api/version")).json()) as { version: string }).version;
}

/** Saves an API key, or removes it (`null`). */
export const saveKey = (name: string, value: string | null) =>
  send(`/api/keys/${encodeURIComponent(name)}`, "PUT", { value });

/**
 * Runs one widget's server part now ("Refresh now") and waits for the run: "done", or "running" when it takes longer
 * than its time limit allows. Throws with why it couldn't run, or the run's error. The new data arrives like any update.
 */
export async function refreshWidget(id: string): Promise<"done" | "running"> {
  const response = await request(`/api/widgets/${encodeURIComponent(id)}/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  return response.status === 202 ? "running" : "done";
}
