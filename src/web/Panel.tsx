import { Component, type CSSProperties, memo, type ReactNode, useCallback, useMemo } from "react";
import { InstanceContext } from "../sdk/context";
import { resolveSettings } from "../sdk/settings";
import { sizeFor } from "../sdk/size";
import { tip } from "../sdk/tooltip";
import type { PlacedWidget, Rect } from "../shared/layout";
import type { WidgetInstance } from "../shared/protocol";
import { saveSettings } from "./api";
import { widgets } from "./registry";
import { useWidgetState } from "./store";

/** CSS Grid placement for a rect in cells (CSS Grid lines count from 1). */
export function gridArea(rect: Rect): CSSProperties {
  return { gridColumn: `${rect.x + 1} / span ${rect.w}`, gridRow: `${rect.y + 1} / span ${rect.h}` };
}

/** Whether the instance is shown as a card (title bar + background): its own choice, else the widget's default. */
export function showsCard(instance: WidgetInstance): boolean {
  return instance.card ?? widgets[instance.type]?.definition.card ?? true;
}

/** One grid cell: the widget (optionally in a card), isolated so a failing widget never affects others. */
export const Panel = memo(function Panel({ instance }: { instance: PlacedWidget }) {
  const entry = widgets[instance.type];
  const state = useWidgetState(instance.id);
  const settings = useMemo(
    () => resolveSettings(entry?.definition.settings, instance.settings),
    [entry, instance.settings],
  );
  // Which layout to show depends only on the cells occupied.
  const size = useMemo(() => {
    if (!entry) return undefined;
    const cells = { w: instance.w, h: instance.h };
    const name = sizeFor(entry.definition.sizes, cells);
    return name === undefined ? undefined : { name, cells };
  }, [entry, instance.w, instance.h]);

  const updateSettings = useCallback(
    (patch: Record<string, unknown>) => saveSettings(instance.id, patch),
    [instance.id],
  );
  const style = gridArea(instance);

  if (!entry) {
    return (
      <section className="panel" style={style} data-widget={instance.id}>
        <div className="panel-message">Unknown widget “{instance.type}”</div>
      </section>
    );
  }

  const { definition } = entry;
  const card = showsCard(instance);
  const waiting = entry.server && state?.data === undefined;

  return (
    // `data-widget` and `data-state`: which widget a panel is and whether it has its data, for tools reading the page
    // (the README's pictures).
    <section
      className={card ? "panel" : "panel panel-bare"}
      style={style}
      data-widget={instance.id}
      data-state={!size ? "too-small" : state?.error ? "error" : waiting ? "loading" : "ready"}
    >
      {card && (
        <header className="panel-header">
          <h2>{instance.title ?? definition.title}</h2>
        </header>
      )}
      {/* The last update failed (the panel still shows older data): the reason on hover, and in the widget's settings. */}
      {state?.error && <span className="panel-status" {...tip(state.error)} />}
      <div className="panel-body">
        {!size ? (
          <div className="panel-message">Too small for this widget</div>
        ) : waiting ? (
          <div className="panel-message">{state?.error ?? "Loading…"}</div>
        ) : (
          // The layout fills the panel; a bigger panel gives it more room, never bigger text.
          <div className="panel-layout">
            <WidgetBoundary resetKey={state?.updatedAt}>
              <InstanceContext.Provider value={instance.id}>
                <definition.Component
                  data={state?.data}
                  settings={settings}
                  size={size}
                  updateSettings={updateSettings}
                />
              </InstanceContext.Provider>
            </WidgetBoundary>
          </div>
        )}
      </div>
    </section>
  );
});

class WidgetBoundary extends Component<{ resetKey: unknown; children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};

  static override getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error) {
    console.error(error);
  }

  override componentDidUpdate(previous: { resetKey: unknown }) {
    // New data may fix the render error, so try again.
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: undefined });
  }

  override render() {
    return this.state.error ? (
      <div className="panel-message panel-error">{this.state.error.message}</div>
    ) : (
      this.props.children
    );
  }
}
