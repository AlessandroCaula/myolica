// Runs each widget instance's server part on its own interval.
//
// Footprint rules implemented here:
// - Only widgets that an open dashboard shows run (`show()`); with no dashboard open, nothing runs.
// - Runs are chained with setTimeout, so a slow fetch never overlaps itself.
// - Unchanged results are not re-sent to the browser.
// - A failure is retried soon (an hourly widget doesn't show an error for an hour), then less and less often
//   (never faster than the widget's minInterval), so a broken API isn't hammered.
// - "Refresh now" runs a widget at once, but at most once a minute: one extra request is harmless, a stream of
//   clicks isn't.

import { parseDuration } from "../sdk/duration";
import { resolveSettings } from "../sdk/settings";
import { messageOf } from "../shared/errors";
import type { DashboardConfig, WidgetInstance, WidgetUpdate } from "../shared/protocol";
import type { ServerRegistryEntry } from "./registry";

const MIN_INTERVAL_MS = 1_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_BACKOFF_MS = 10 * 60_000;
/** The first retry after a failure, unless the widget's minInterval or interval says otherwise. */
const RETRY_MS = 60_000;
/** The shortest time between two "Refresh now" of one widget. */
const REFRESH_GAP_MS = 60_000;

type Publish = (update: WidgetUpdate) => void;

class Job {
  readonly key: string;
  private readonly interval: number;
  /** Delay before the first retry; it doubles with each failure in a row. */
  private readonly retry: number;
  private readonly timeout: number;
  private readonly settings: unknown;
  private state: unknown;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private abort: AbortController | undefined;
  private active = false;
  private running = false;
  /** When "Refresh now" last ran it (0: never). */
  private refreshedAt = 0;
  private failures = 0;
  private lastJson: string | undefined;
  last: WidgetUpdate | undefined;

  constructor(
    private readonly instance: WidgetInstance,
    private readonly entry: Required<ServerRegistryEntry>,
    private readonly publish: Publish,
  ) {
    const { server, definition } = entry;
    this.key = jobKey(instance);
    const minInterval = Math.max(MIN_INTERVAL_MS, server.minInterval ? parseDuration(server.minInterval) : 0);
    this.interval = Math.max(minInterval, parseDuration(instance.interval ?? server.interval));
    this.retry = Math.min(this.interval, Math.max(RETRY_MS, minInterval));
    this.timeout = server.timeout ? parseDuration(server.timeout) : DEFAULT_TIMEOUT_MS;
    this.settings = resolveSettings(definition.settings, instance.settings);
    this.state = server.initialState?.();
  }

  start() {
    if (this.active) return;
    this.active = true;
    // Resume where we left off: only run immediately if the last result is stale.
    const age = this.last ? Date.now() - this.last.updatedAt : Infinity;
    this.schedule(Math.max(0, this.interval - age));
  }

  stop() {
    this.active = false;
    clearTimeout(this.timer);
    this.abort?.abort();
  }

  /** Runs now, unless it's running already. Returns why it can't, or undefined. */
  refresh(): string | undefined {
    if (!this.active) return "Not shown on an open dashboard";
    if (this.running) return undefined;
    const wait = this.refreshedAt + REFRESH_GAP_MS - Date.now();
    if (wait > 0) return `Refreshed just now: try again in ${Math.ceil(wait / 1000)} s`;
    this.refreshedAt = Date.now();
    this.schedule(0);
    return undefined;
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), delay);
  }

  private async run() {
    this.running = true;
    const stopped = new AbortController();
    this.abort = stopped;
    const signal = AbortSignal.any([stopped.signal, AbortSignal.timeout(this.timeout)]);
    try {
      const data = await this.entry.server.fetch({
        settings: this.settings,
        state: this.state,
        signal,
        instanceId: this.instance.id,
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
    } catch (err) {
      // Cancelled by `stop()`, not a failure (a timeout still is one).
      if (stopped.signal.aborted) return;
      this.failures++;
      // Only the time limit is left to abort it: say so plainly, not "The operation timed out".
      const message = signal.aborted ? `The data source didn't answer within ${seconds(this.timeout)}` : messageOf(err);
      console.warn(`[${this.instance.id}] ${message}`);
      this.emit({ id: this.instance.id, error: message, updatedAt: Date.now() });
    } finally {
      this.running = false;
    }
    if (!this.active) return;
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

/** Identity of a job: if any of this changes, the job is recreated. */
const jobKey = (i: WidgetInstance) => JSON.stringify([i.id, i.type, i.interval, i.settings ?? {}]);

export class Scheduler {
  private jobs = new Map<string, Job>();
  /** Ids of the widgets some open dashboard shows. */
  private visible: ReadonlySet<string> = new Set();

  constructor(
    private readonly registry: Readonly<Record<string, ServerRegistryEntry>>,
    private readonly publish: Publish,
  ) {}

  /** Reconcile jobs with the layout, keeping state of instances that did not change. */
  sync(config: DashboardConfig) {
    const next = new Map<string, Job>();
    for (const instance of config.widgets) {
      const entry = this.registry[instance.type];
      if (!entry?.server) continue;
      const existing = this.jobs.get(instance.id);
      if (existing?.key === jobKey(instance)) {
        next.set(instance.id, existing);
      } else {
        existing?.stop();
        const job = new Job(instance, entry as Required<ServerRegistryEntry>, this.publish);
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

  /** "Refresh now" for one widget. Returns why it can't run, or undefined when it does (or already is). */
  refresh(id: string): string | undefined {
    const job = this.jobs.get(id);
    return job ? job.refresh() : "Save the layout first";
  }

  snapshot(): WidgetUpdate[] {
    return [...this.jobs.values()].flatMap((job) => (job.last ? [job.last] : []));
  }
}
