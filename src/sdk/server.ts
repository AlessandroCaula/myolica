// Widget SDK — server side. Imported only by widgets' `server.ts` files.
// Never import this from `widget.tsx` (it would pull server code into the browser bundle).

import type { Duration } from "./duration";

export type { Duration } from "./duration";

export interface ServerContext<S = {}, St = undefined> {
  /** Resolved settings for this instance (defaults + overrides). */
  settings: S;
  /** Mutable per-instance state that survives between runs (e.g. history buffers). */
  state: St;
  /** Aborted on timeout or when the instance is removed. Pass it to fetch/run. */
  signal: AbortSignal;
  instanceId: string;
}

export interface ServerDefinition<D, S = {}, St = undefined> {
  /** How often `fetch` runs while a dashboard is open, unless the instance sets its own. Minimum 1s. */
  interval: Duration;
  /** The fastest interval an instance may choose, e.g. to respect an API's rate limit. Defaults to 1s. */
  minInterval?: Duration;
  /** Max time a single run may take. Defaults to 10s. */
  timeout?: Duration;
  initialState?: () => St;
  /** Return only what the UI needs — the result is sent to the browser as JSON. */
  fetch(ctx: ServerContext<S, St>): Promise<D> | D;
}

export function defineServer<D, S = {}, St = undefined>(
  definition: ServerDefinition<D, S, St>,
): ServerDefinition<D, S, St> {
  return definition;
}

/** The data type produced by a server definition: `export type Data = DataOf<typeof server>`. */
export type DataOf<T> = T extends ServerDefinition<infer D, any, any> ? Awaited<D> : never;

/** Run a command and return its stdout. Throws on non-zero exit. */
export async function run(cmd: string[], signal?: AbortSignal): Promise<string> {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore", signal });
  const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  if (code !== 0) throw new Error(`${cmd[0]} exited with code ${code}`);
  return stdout;
}

/** fetch + status check + JSON parse. */
export async function fetchJson<T>(url: string | URL, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return (await res.json()) as T;
}
