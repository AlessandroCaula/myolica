// Runs each widget instance's server part on its own interval.
//
// Footprint rules implemented here:
// - Only widgets that an open dashboard shows run (`show()`); with no dashboard open, nothing runs.
// - Runs are chained with setTimeout and queued one after another, so a slow fetch never overlaps itself (not even
//   the stopped run of the same widget before its settings changed).
// - Unchanged results are not re-sent to the browser.
// - A failure is retried soon (an hourly widget doesn't show an error for an hour), then less and less often
//   (never faster than the widget's minInterval), so a broken API isn't hammered.
// - "Refresh now" runs a widget at once, but at most once a minute: one extra request is harmless, a stream of
//   clicks isn't.
// - A widget whose settings change runs again at once, keeping its state (history, previous readings) and its last
//   data until then: a site added to the site monitor doesn't wipe the other sites' history. The widget drops what
//   its new settings no longer need.

import { parseDuration } from "../sdk/duration";
import { resolveSettings } from "../sdk/settings";
import { messageOf } from "../shared/errors";
import { dashboardLocation } from "../shared/location";
import type { DashboardConfig, WidgetInstance, WidgetUpdate } from "../shared/protocol";
import type { ServerRegistryEntry } from "./registry";

const MIN_INTERVAL_MS = 1_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_BACKOFF_MS = 10 * 60_000;
/** The first retry after a failure, unless the widget's minInterval or interval says otherwise. */
const RETRY_MS = 60_000;
/** The shortest time between two "Refresh now" of one widget. */
const REFRESH_GAP_MS = 60_000;
/** The longest "Refresh now" waits for its run before answering "still running": well under WebKit's ~60 s. */
const MAX_REFRESH_WAIT_MS = 30_000;

type Publish = (update: WidgetUpdate) => void;
/** The API keys (see secrets.ts): read one, and record whether its service accepted it. */
export interface KeyAccess {
  get(name: string): string | undefined;
  report(name: string, accepted: boolean): void;
}
const NO_KEYS: KeyAccess = { get: () => undefined, report: () => {} };

class Job {
  readonly key: string;
  private readonly interval: number;
  private readonly minInterval: number;
  /** Delay before the first retry; it doubles with each failure in a row. */
  private readonly retry: number;
  private readonly timeout: number;
  private readonly settings: unknown;
  private state: unknown;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private abort: AbortController | undefined;
  private active = false;
  /** A run is queued or in progress: another isn't scheduled meanwhile. */
  private running = false;
  /** Counts `stop()`s: a run queued before the last one is skipped. */
  private generation = 0;
  /** When "Refresh now" last ran it (0: never). */
  private refreshedAt = 0;
  /** When the last run started (0: never). */
  private startedAt = 0;
  /** An API key it uses changed since its last run started: its data must be fetched again. */
  private stale = false;
  private failures = 0;
  private lastJson: string | undefined;
  /** The runs queued and in progress, one after another (resolves when the last ends, however it ends). */
  private queue: Promise<void> = Promise.resolve();
  /** "Refresh now" requests waiting for the next run to end. */
  private waiting: ((end: RefreshEnd) => void)[] = [];
  last: WidgetUpdate | undefined;

  constructor(
    private readonly instance: WidgetInstance,
    private readonly entry: Required<ServerRegistryEntry>,
    private readonly publish: Publish,
    private readonly keys: KeyAccess,
    /** The dashboard's location, for widgets that read it. */
    private readonly location: string | undefined,
    /** The same widget before its settings changed (already stopped): its state carries over. */
    previous?: Job,
  ) {
    const { server, definition } = entry;
    this.key = jobKey(instance, location);
    this.minInterval = Math.max(MIN_INTERVAL_MS, server.minInterval ? parseDuration(server.minInterval) : 0);
    this.interval = Math.max(this.minInterval, parseDuration(instance.interval ?? server.interval));
    this.retry = Math.min(this.interval, Math.max(RETRY_MS, this.minInterval));
    this.timeout = server.timeout ? parseDuration(server.timeout) : DEFAULT_TIMEOUT_MS;
    this.settings = resolveSettings(definition.settings, instance.settings);
    // The same widget type keeps the same shape of state; the widget itself drops what its new settings no longer
    // need (the site monitor forgets removed sites).
    if (previous && previous.instance.type === instance.type) {
      this.state = previous.state;
      // Its first run waits for the stopped one, so they never use the state at once; but no longer than that run's
      // time limit, in case it ignores being stopped.
      this.queue = Promise.race([previous.queue, Bun.sleep(previous.timeout)]);
      // A dashboard opened meanwhile shows the last data rather than a loader; it's out of date, so it runs at once.
      this.last = previous.last;
      this.lastJson = previous.lastJson;
      this.stale = true;
    } else {
      this.state = server.initialState?.();
    }
  }

  start() {
    if (this.active) return;
    this.active = true;
    // Resume where we left off: only run immediately if the last result is out of date.
    const age = this.last ? Date.now() - this.last.updatedAt : Infinity;
    this.schedule(this.stale ? this.soonest() : Math.max(0, this.interval - age));
  }

  stop() {
    this.active = false;
    this.generation++;
    clearTimeout(this.timer);
    this.abort?.abort();
    // The stopped run no longer counts: started again, it schedules its own (and "Refresh now" may start one).
    this.running = false;
    this.ended({ error: STOPPED });
  }

  /**
   * "Refresh now": runs at once, or joins the run already under way (just as fresh). Returns why it can't run, or
   * how that run ended: done (also when the data hadn't changed, which sends the page no update), its error, or still
   * running when it takes longer than its time limit allows.
   */
  refresh(): string | Promise<RefreshEnd> {
    if (!this.active) return "Not shown on an open dashboard";
    if (!this.running) {
      const wait = this.refreshedAt + REFRESH_GAP_MS - Date.now();
      if (wait > 0) return `Refreshed just now: try again in ${Math.ceil(wait / 1000)} s`;
      this.refreshedAt = Date.now();
      this.schedule(0);
      // Counts as under way from now, not from when the timer fires: a second refresh meanwhile joins this run.
      this.running = true;
    }
    return new Promise((resolve) => {
      const answer = (end: RefreshEnd) => {
        clearTimeout(timer);
        resolve(end);
      };
      // Its time limit, plus as long again for the stopped run it may wait behind (after a settings change), but never
      // more than the page's browser lets a request wait for an answer (WebKit gives up after about 60 s).
      const timer = setTimeout(
        () => {
          this.waiting = this.waiting.filter((waiting) => waiting !== answer);
          resolve({ running: true });
        },
        Math.min(2 * this.timeout + 1000, MAX_REFRESH_WAIT_MS),
      );
      this.waiting.push(answer);
    });
  }

  /** Answers the "Refresh now" requests waiting for this run. */
  private ended(end: RefreshEnd) {
    for (const answer of this.waiting.splice(0)) answer(end);
  }

  /** Whether its widget declares this API key. */
  uses(key: string): boolean {
    return Boolean(this.entry.definition.keys?.[key]);
  }

  /**
   * A key it uses changed: fetch again as soon as its minInterval allows (the service's rate limit). Mid-run, right
   * after this run (it read the old key); not shown, as soon as it's shown again.
   */
  rerun() {
    this.stale = true;
    if (this.active && !this.running) this.schedule(this.soonest());
  }

  /** The delay before the next run that its minInterval allows. */
  private soonest(): number {
    return Math.max(0, this.startedAt + this.minInterval - Date.now());
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.running = true;
      const generation = this.generation;
      this.queue = this.queue.then(() => this.run(generation));
    }, delay);
  }

  private async run(generation: number) {
    // Stopped while it waited its turn (and maybe started again, with its own run queued). A stopped run answers no
    // "Refresh now": stop() told those waiting already, and any waiting now are for the next run.
    if (generation !== this.generation) return;
    this.stale = false;
    this.startedAt = Date.now();
    const stopped = new AbortController();
    this.abort = stopped;
    const signal = AbortSignal.any([stopped.signal, AbortSignal.timeout(this.timeout)]);
    try {
      const data = await this.entry.server.fetch({
        settings: this.settings,
        state: this.state,
        signal,
        // Only the keys the widget declares.
        secret: (name) => (this.uses(name) ? this.keys.get(name) : undefined),
        reportKey: (name, accepted) => {
          if (this.uses(name)) this.keys.report(name, accepted);
        },
        location: this.location,
      });
      // Stopped meanwhile: even if it was started again since (a page reload), this run's result is stale.
      if (stopped.signal.aborted) return;
      const json = JSON.stringify(data);
      const recovered = this.failures > 0;
      this.failures = 0;
      if (json !== this.lastJson || recovered) {
        this.lastJson = json;
        this.emit({ id: this.instance.id, data, updatedAt: Date.now() });
      }
      this.ended({ done: true });
    } catch (err) {
      // Cancelled by `stop()`, not a failure (a timeout still is one).
      if (stopped.signal.aborted) return;
      this.failures++;
      // Only the time limit is left to abort it: say so plainly, not "The operation timed out".
      const message = signal.aborted ? `The data source didn't answer within ${seconds(this.timeout)}` : messageOf(err);
      console.warn(`[${this.instance.id}] ${message}`);
      this.emit({ id: this.instance.id, error: message, updatedAt: Date.now() });
      this.ended({ error: message });
    } finally {
      if (generation === this.generation) this.running = false;
    }
    if (!this.active || generation !== this.generation) return;
    if (this.stale) return this.schedule(this.soonest());
    // Slow widgets retry sooner than their interval, fast ones back off up to MAX_BACKOFF_MS.
    const retry = Math.min(Math.max(this.interval, MAX_BACKOFF_MS), this.retry * 2 ** (this.failures - 1));
    this.schedule(this.failures ? retry : this.interval);
  }

  private emit(update: WidgetUpdate) {
    // Keep the last good data in the snapshot so new clients see it alongside the error.
    this.last = update.error ? { ...this.last, ...update } : update;
    this.publish(update);
  }
}

const seconds = (ms: number) => `${Math.max(1, Math.round(ms / 1000))} s`;

/** How the run a "Refresh now" waited for ended. */
export type RefreshEnd = { done: true } | { error: string } | { running: true };

/** What a "Refresh now" waiting for a run hears when the run is stopped (settings changed, no dashboard shows it). */
const STOPPED = "Stopped before it finished";

/**
 * Identity of a job: if any of this changes, the job is recreated. The location too, for every widget: it changes
 * rarely, and a widget reading it then can't be left behind.
 */
const jobKey = (i: WidgetInstance, location: string | undefined) =>
  JSON.stringify([i.id, i.type, i.interval, i.settings ?? {}, location]);

export class Scheduler {
  private jobs = new Map<string, Job>();
  /** Ids of the widgets some open dashboard shows. */
  private visible: ReadonlySet<string> = new Set();

  constructor(
    private readonly registry: Readonly<Record<string, ServerRegistryEntry>>,
    private readonly publish: Publish,
    private readonly keys: KeyAccess = NO_KEYS,
  ) {}

  /** Reconcile jobs with the layout, keeping state of instances that did not change. */
  sync(config: DashboardConfig) {
    const next = new Map<string, Job>();
    const location = dashboardLocation(config.settings);
    for (const instance of config.widgets) {
      const entry = this.registry[instance.type];
      if (!entry?.server) continue;
      const existing = this.jobs.get(instance.id);
      if (existing?.key === jobKey(instance, location)) {
        next.set(instance.id, existing);
      } else {
        existing?.stop();
        const job = new Job(
          instance,
          entry as Required<ServerRegistryEntry>,
          this.publish,
          this.keys,
          location,
          existing,
        );
        if (this.visible.has(instance.id)) job.start();
        next.set(instance.id, job);
      }
    }
    for (const [id, job] of this.jobs) if (!next.has(id)) job.stop();
    this.jobs = next;
  }

  /** Runs exactly the widgets with these ids (starting a job is a no-op if it's already running). */
  show(ids: ReadonlySet<string>) {
    this.visible = ids;
    for (const [id, job] of this.jobs) ids.has(id) ? job.start() : job.stop();
  }

  /** "Refresh now" for one widget: why it can't run, or how its run ended. See `Job.refresh`. */
  refresh(id: string): string | Promise<RefreshEnd> {
    const job = this.jobs.get(id);
    return job ? job.refresh() : "Save the layout first";
  }

  /** Fetches again, as soon as allowed, the data of every widget that uses this API key (it was entered or removed). */
  rerunUsing(key: string) {
    for (const job of this.jobs.values()) if (job.uses(key)) job.rerun();
  }

  snapshot(): WidgetUpdate[] {
    return [...this.jobs.values()].flatMap((job) => (job.last ? [job.last] : []));
  }
}
