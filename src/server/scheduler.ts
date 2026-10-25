// Runs each widget instance's server part on its own interval.
//
// Footprint rules implemented here:
// - Only widgets that an open dashboard shows run (`show()`); with no dashboard open, nothing runs.
// - Runs are chained with setTimeout, so a slow fetch never overlaps itself.
// - Unchanged results are not re-sent to the browser.
// - Failures back off exponentially instead of hammering a broken API.

import { parseDuration } from "../sdk/duration";
import { resolveSettings } from "../sdk/settings";
import type { DashboardConfig, WidgetInstance, WidgetUpdate } from "../shared/protocol";
import type { ServerRegistryEntry } from "./registry";

const MIN_INTERVAL_MS = 1_000;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_BACKOFF_MS = 10 * 60_000;

type Publish = (update: WidgetUpdate) => void;

class Job {
  readonly key: string;
  private readonly interval: number;
  private readonly timeout: number;
  private readonly settings: unknown;
  private state: unknown;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private abort: AbortController | undefined;
  private active = false;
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
    this.interval = Math.max(
      MIN_INTERVAL_MS,
      server.minInterval ? parseDuration(server.minInterval) : 0,
      parseDuration(instance.interval ?? server.interval),
    );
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

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), delay);
  }

  private async run() {
    this.abort = new AbortController();
    const signal = AbortSignal.any([this.abort.signal, AbortSignal.timeout(this.timeout)]);
    try {
      const data = await this.entry.server.fetch({
        settings: this.settings,
        state: this.state,
        signal,
        instanceId: this.instance.id,
      });
      if (!this.active) return;
      const json = JSON.stringify(data);
      const recovered = this.failures > 0;
      this.failures = 0;
      if (json !== this.lastJson || recovered) {
        this.lastJson = json;
        this.emit({ id: this.instance.id, data, updatedAt: Date.now() });
      }
    } catch (err) {
      if (!this.active) return;
      this.failures++;
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[${this.instance.id}] ${message}`);
      this.emit({ id: this.instance.id, error: message, updatedAt: Date.now() });
    }
    if (!this.active) return;
    const backoff = this.failures ? Math.min(MAX_BACKOFF_MS, this.interval * 2 ** (this.failures - 1)) : 0;
    this.schedule(Math.max(this.interval, backoff));
  }

  private emit(update: WidgetUpdate) {
    // Keep the last good data in the snapshot so new clients see it alongside the error.
    this.last = update.error ? { ...this.last, ...update } : update;
    this.publish(update);
  }
}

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

  snapshot(): WidgetUpdate[] {
    return [...this.jobs.values()].flatMap((job) => (job.last ? [job.last] : []));
  }
}
