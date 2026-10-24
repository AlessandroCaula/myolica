import type { DashboardConfig } from "../../shared/protocol";

/** Saves the layout. Throws with the server's validation message when it's rejected. */
export async function saveLayout(config: DashboardConfig): Promise<void> {
  const response = await fetch("/api/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  if (response.ok) return;
  const body = (await response.json().catch(() => undefined)) as { error?: string } | undefined;
  throw new Error(body?.error ?? `Saving failed (${response.status})`);
}
