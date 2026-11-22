// Client state, fed by the server's event stream. Each widget subscribes to its own
// entry only, so an update re-renders exactly one panel.

import { useCallback, useSyncExternalStore } from "react";
import { forgetStoredState } from "../sdk/context";
import { type DashboardConfig, EVENTS, type LayoutError, type WidgetUpdate } from "../shared/protocol";

interface WidgetState {
  data?: unknown;
  error?: string;
  updatedAt?: number;
}

type Listener = () => void;

const widgetStates = new Map<string, WidgetState>();
const widgetListeners = new Map<string, Set<Listener>>();
let config: DashboardConfig | undefined;
let layoutError: LayoutError | undefined;
let connected = false;
const globalListeners = new Set<Listener>();

function notifyGlobal() {
  for (const listener of globalListeners) listener();
}

function applyUpdate(update: WidgetUpdate) {
  const previous = widgetStates.get(update.id);
  widgetStates.set(update.id, {
    data: "data" in update ? update.data : previous?.data,
    error: update.error,
    updatedAt: update.updatedAt,
  });
  for (const listener of widgetListeners.get(update.id) ?? []) listener();
}

/** Drops everything kept for widgets that were removed from the layout (on every board). */
function forgetRemoved(next: DashboardConfig) {
  const ids = new Set(next.widgets.map((w) => w.id));
  for (const id of widgetStates.keys()) if (!ids.has(id)) widgetStates.delete(id);
  for (const id of widgetListeners.keys()) if (!ids.has(id)) widgetListeners.delete(id);
  forgetStoredState(ids);
}

let source: EventSource | undefined;

/** Opens (or reopens) the event stream. `view` tells the server what this screen shows, e.g. "screen=1512x860". */
export function connect(view: string) {
  source?.close();
  source = new EventSource(`/api/events?${view}`);
  source.addEventListener("open", () => {
    connected = true;
    notifyGlobal();
  });
  source.addEventListener("error", () => {
    // EventSource reconnects by itself; the server re-sends layout + snapshot on reconnect.
    connected = false;
    notifyGlobal();
  });
  source.addEventListener(EVENTS.layout, (event) => {
    config = JSON.parse(event.data) as DashboardConfig;
    layoutError = undefined;
    forgetRemoved(config);
    notifyGlobal();
  });
  source.addEventListener(EVENTS.layoutError, (event) => {
    layoutError = JSON.parse(event.data) as LayoutError;
    notifyGlobal();
  });
  source.addEventListener(EVENTS.update, (event) => applyUpdate(JSON.parse(event.data)));
}

/** Show a layout right away (e.g. one just saved) instead of waiting for the server to send it back. */
export function showConfig(next: DashboardConfig) {
  config = next;
  notifyGlobal();
}

function subscribeGlobal(listener: Listener) {
  globalListeners.add(listener);
  return () => globalListeners.delete(listener);
}

export function useConfig(): DashboardConfig | undefined {
  return useSyncExternalStore(subscribeGlobal, () => config);
}

/** Why the server can't use the layout file, while it can't. */
export function useLayoutError(): LayoutError | undefined {
  return useSyncExternalStore(subscribeGlobal, () => layoutError);
}

export function useConnected(): boolean {
  return useSyncExternalStore(subscribeGlobal, () => connected);
}

export function useWidgetState(id: string): WidgetState | undefined {
  const subscribe = useCallback(
    (listener: Listener) => {
      let set = widgetListeners.get(id);
      if (!set) {
        set = new Set();
        widgetListeners.set(id, set);
      }
      set.add(listener);
      return () => set.delete(listener);
    },
    [id],
  );
  return useSyncExternalStore(subscribe, () => widgetStates.get(id));
}
