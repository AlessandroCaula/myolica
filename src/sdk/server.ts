// Widget SDK — server side. Imported only by widgets' `server.ts` files.
// Never import this from `widget.tsx` (it would pull server code into the browser bundle).

import type { Duration } from "./duration";
import { searchPlace } from "./places";

export { proxyImage } from "../server/images";
/** This computer's time zone ("Europe/Berlin"), when it's a place: for defaults that follow the region. */
export { localZone } from "../shared/location";
export type { Duration } from "./duration";
export { BROWSER_HEADERS, fetchJson, fetchJsonPage, fetchText, HttpError, postJson } from "./http";
export type { Place } from "./places";
export { parseNamedList } from "./settings";

export interface ServerContext<S = {}, St = undefined> {
  /** Resolved settings for this instance (defaults + overrides). */
  settings: S;
  /**
   * Mutable per-instance state that survives between runs (e.g. history buffers), and also a change of the
   * instance's settings: drop what the new settings no longer need (the site monitor forgets removed sites).
   */
  state: St;
  /** Aborted on timeout or when the instance is removed. Pass it to fetch/run. */
  signal: AbortSignal;
  /**
   * An API key the widget declares in `keys` (e.g. "FOOTBALL_DATA_KEY"): from `.env`, or as entered in Settings →
   * API keys. Undefined when it isn't set (or not declared). Never send it, or anything containing it, to the page.
   */
  secret: (name: string) => string | undefined;
  /**
   * Tells Settings whether the service accepted the key: call with false when it refuses it (e.g. HTTP 401/403), with
   * true when a request with it worked. A refused key shows as such until it works or is changed.
   */
  reportKey: (name: string, accepted: boolean) => void;
  /**
   * The dashboard's location (Settings → General), for a widget whose own place setting is empty: a place name, or
   * this computer's time zone ("Europe/Berlin"), both understood by `findPlace`. Undefined when there's none.
   */
  location: string | undefined;
}

export interface ServerDefinition<D, S = {}, St = undefined> {
  /** How often `fetch` runs while a dashboard is open, unless the instance sets its own. Minimum 1s. */
  interval: Duration;
  /** The fastest interval an instance may choose, e.g. to respect an API's rate limit. Defaults to 1s. */
  minInterval?: Duration;
  /** Max time a single run may take. Defaults to 10s. */
  timeout?: Duration;
  /** The state of a new instance (see `ServerContext.state`: it's kept when the settings change). */
  initialState?: () => St;
  /** Return only what the UI needs — the result is sent to the browser as JSON. */
  fetch(ctx: ServerContext<S, St>): Promise<D> | D;
  /**
   * Invented sample data, used instead of `fetch` in demo mode (`MYOLICA_DEMO=1`), which only the README's pictures
   * use (`bun run readme`): for a widget that needs an API key (its real data would be someone's own) or whose service
   * limits requests. Never real data; times relative to `now`, so pictures don't look dated. Optional: without it, the
   * pictures show live data. Typed as `fetch`'s result, so a change to the data that the demo misses fails the typecheck.
   * `now` is the same on every run (when demo mode started), so the data doesn't change between runs.
   */
  demo?(ctx: DemoContext<S>): NoInfer<D>;
}

/** What a widget's `demo` gets: its settings, and when demo mode started. */
export interface DemoContext<S = {}> {
  settings: S;
  now: number;
}

export function defineServer<D, S = {}, St = undefined>(
  definition: ServerDefinition<D, S, St>,
): ServerDefinition<D, S, St> {
  return definition;
}

/** The data type produced by a server definition: `export type Data = DataOf<typeof server>`. */
// biome-ignore lint/suspicious/noExplicitAny: matches any server part to read its data type; settings and state don't matter here
export type DataOf<T> = T extends ServerDefinition<infer D, any, any> ? Awaited<D> : never;

/**
 * Numbers that look random but are the same on every run, from 0 up to 1: for a widget's `demo` (a history that
 * looks real, without the README's pictures changing each time they're taken).
 */
export function seededRandom(seed: number): () => number {
  // Any number works as a seed: made a whole number from 1 to 2³¹ − 2, where this generator stays.
  let state = (Math.abs(Math.trunc(seed)) % 2147483646) + 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Run a command and return its stdout. Throws on non-zero exit. */
export async function run(cmd: string[], signal?: AbortSignal): Promise<string> {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore", signal });
  const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  if (code !== 0) throw new Error(`${cmd[0]} exited with code ${code}`);
  return stdout;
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
 * the same time). A failed search is forgotten, so it's retried on the next update. Extra arguments (e.g. an API
 * key) are passed on to the search but aren't part of what's remembered: only pass ones that can't change the result.
 * The search runs on its own 15 s timeout; a caller's `signal` only stops that caller waiting.
 */
export function rememberSearches<T, A extends unknown[] = []>(
  search: (query: string, signal: AbortSignal, ...extra: A) => Promise<T>,
) {
  const searches = new Map<string, Promise<T>>();
  return (query: string, signal: AbortSignal, ...extra: A): Promise<T> => {
    const key = query.trim().toLowerCase();
    let pending = searches.get(key);
    if (!pending) {
      // Its own timeout, not the caller's signal: other widgets may be waiting on the same search.
      pending = search(key, AbortSignal.timeout(SEARCH_TIMEOUT_MS), ...extra);
      searches.set(key, pending);
      pending.catch(() => searches.delete(key));
    }
    return untilAborted(pending, signal);
  };
}

const SEARCH_TIMEOUT_MS = 15_000;

/** `promise`, or a rejection as soon as `signal` aborts: the caller stops waiting, the work goes on for the others. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

/** "Rome, IT" → its coordinates and time zone (Open-Meteo's place search), looked up once and shared by all widgets. */
export const findPlace = rememberSearches(searchPlace);
