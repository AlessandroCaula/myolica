// Widget SDK — server side. Imported only by widgets' `server.ts` files.
// Never import this from `widget.tsx` (it would pull server code into the browser bundle).

import type { Duration } from "./duration";

export type { Duration } from "./duration";
export { proxyImage } from "../server/images";
export { parseNamedList } from "./settings";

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

/** fetch + status check. `headers` for APIs that need e.g. a User-Agent or a key. */
async function request(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<Response> {
  const res = await fetch(url, { signal, headers });
  if (!res.ok) {
    // Many APIs explain the error in a JSON "message" (e.g. "Your API token is invalid."): show it, briefly.
    const message = await res.json().then((body: { message?: unknown }) => body.message, () => undefined);
    const detail = typeof message === "string" ? `: ${message.slice(0, 80)}` : "";
    throw new Error(`${new URL(url).host} responded ${res.status}${detail}`);
  }
  return res;
}

/** fetch as text (e.g. RSS/XML, CSV). Throws a short message on HTTP errors. */
export async function fetchText(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<string> {
  return (await request(url, signal, headers)).text();
}

/** fetch + JSON parse. Throws a short message on HTTP errors. */
export async function fetchJson<T>(url: string | URL, signal?: AbortSignal, headers?: HeadersInit): Promise<T> {
  return (await (await request(url, signal, headers)).json()) as T;
}

/**
 * Loads every item (feeds, symbols, …) in parallel. One failing item doesn't hide the others: it's listed in
 * `failed` (by `nameOf`) for the widget to mention. Throws the first error only when every item failed.
 */
export async function loadEach<T, R>(
  items: readonly T[],
  load: (item: T) => Promise<R>,
  nameOf: (item: T) => string,
): Promise<{ loaded: { item: T; result: R }[]; failed: string[] }> {
  const results = await Promise.allSettled(items.map(load));
  const loaded: { item: T; result: R }[] = [];
  const failed: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") loaded.push({ item: items[i]!, result: result.value });
    else failed.push(nameOf(items[i]!));
  });
  if (loaded.length === 0 && results[0]?.status === "rejected") throw results[0].reason;
  return { loaded, failed };
}

/**
 * Remembers each finished search, shared by all instances (two widgets with the same team search once, even at
 * the same time). A failed search is forgotten, so it's retried on the next update.
 */
export function rememberSearches<T>(search: (query: string, signal: AbortSignal) => Promise<T>) {
  const searches = new Map<string, Promise<T>>();
  return (query: string, signal: AbortSignal): Promise<T> => {
    const key = query.trim().toLowerCase();
    let pending = searches.get(key);
    if (!pending) {
      pending = search(key, signal);
      searches.set(key, pending);
      pending.catch(() => searches.delete(key));
    }
    return pending;
  };
}
