// Checking one site (does its server answer, and how fast) and one service (what its status page says).

import { fetchJson } from "@myolica/sdk/server";

/** A site or status page that hasn't answered by then counts as down: well within the run's 10 s. */
const TIMEOUT_MS = 8_000;

export type SiteCheck = { up: true; ms: number } | { up: false; reason: string };

/**
 * The address to check: "myblog.dk" → https://myblog.dk/, "http://192.168.1.20:8123" as it is. Only http(s).
 * Undefined when it isn't a web address.
 */
export function siteUrl(text: string): URL | undefined {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A site is up when its server answers, even with a redirect or a 4xx (a login page's 401): only a 5xx says the
 * server failed.
 */
export const answeredUp = (status: number) => status < 500;

/** Why a site couldn't be reached, in a few words (from Bun's error codes). */
export function reasonOf(err: unknown): string {
  if (err instanceof DOMException && err.name === "TimeoutError") return "No answer";
  const code = String((err as { code?: unknown } | null)?.code ?? "");
  if (code === "ENOTFOUND") return "Address not found";
  if (code === "ECONNREFUSED") return "Refused";
  if (/CERT|TLS|SSL/.test(code)) return "Certificate problem";
  return "Unreachable";
}

/**
 * Asks the site once and times its answer. Only the status is read: the page itself is never downloaded.
 * Redirects aren't followed, so a check never wanders off to another site.
 */
export async function checkSite(url: URL, signal: AbortSignal): Promise<SiteCheck> {
  const started = performance.now();
  try {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) });
    const ms = Math.round(performance.now() - started);
    await res.body?.cancel();
    return answeredUp(res.status) ? { up: true, ms } : { up: false, reason: `Error ${res.status}` };
  } catch (err) {
    // The whole run was stopped (timeout, widget removed): not the site's fault, so it isn't recorded as down.
    if (signal.aborted) throw err;
    return { up: false, reason: reasonOf(err) };
  }
}

export type ServiceState = "up" | "degraded" | "down";

/**
 * A status page's indicator as one of three states. Only "critical" is down: services report "major" for a
 * partial outage too (Cloudflare with one region out), which is degraded, not down.
 */
export const serviceState = (indicator: string): ServiceState =>
  indicator === "none" ? "up" : indicator === "critical" ? "down" : "degraded";

interface StatusResponse {
  status?: { indicator?: unknown; description?: unknown };
}

/**
 * What a service's status page says now: its state, in its own words ("Partially Degraded Service"). `address` is
 * the status page's (www.githubstatus.com); its summary is at the same place on every Statuspage page.
 */
export async function checkService(name: string, address: string, signal: AbortSignal) {
  const page = siteUrl(address);
  if (!page) throw new Error(`${name}: not a web address`);
  const url = new URL("/api/v2/status.json", page);
  const { status } = await fetchJson<StatusResponse>(url, AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]));
  if (typeof status?.indicator !== "string") throw new Error(`${name}'s status page answered without a status`);
  return {
    name,
    state: serviceState(status.indicator),
    text: typeof status.description === "string" ? status.description : "",
  };
}
