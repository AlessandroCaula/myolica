import { Component, memo, useCallback, useMemo, type CSSProperties, type ReactNode } from "react";
import { InstanceContext } from "../sdk/context";
import { resolveSettings } from "../sdk/settings";
import { layoutFor, zoomFor } from "../sdk/size";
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
  // Which layout to show, and how much to enlarge it, depend only on the cells occupied.
  const layout = useMemo(() => {
    if (!entry) return undefined;
    const { sizes } = entry.definition;
    const cells = { w: instance.w, h: instance.h };
    const name = layoutFor(sizes, cells);
    if (name === undefined) return undefined;
    const zoom = entry.definition.scale === false ? 1 : zoomFor(sizes[name]!, cells);
    return { size: { name, cells }, style: { "--zoom": zoom } as CSSProperties };
  }, [entry, instance.w, instance.h]);

  const updateSettings = useCallback((patch: Record<string, unknown>) => saveSettings(instance.id, patch), [instance.id]);
  const style = gridArea(instance);

  if (!entry) {
    return (
      <section className="panel" style={style}>
        <div className="panel-message">Unknown widget “{instance.type}”</div>
      </section>
    );
  }

  const { definition } = entry;
  const card = showsCard(instance);
  const waiting = entry.server && state?.data === undefined;

  return (
    <section className={card ? "panel" : "panel panel-bare"} style={style}>
      {card && (
        <header className="panel-header">
          <h2>{instance.title ?? definition.title}</h2>
        </header>
      )}
      {state?.error && <span className="panel-status" {...tip(state.error)} />}
      <div className="panel-body">
        {!layout ? (
          <div className="panel-message">Too small for this widget</div>
        ) : waiting ? (
          <div className="panel-message">{state?.error ?? "Loading…"}</div>
        ) : (
          // The layout is drawn at its own size and enlarged as a whole to fill a bigger panel.
          <div className="panel-layout" style={layout.style}>
            <WidgetBoundary resetKey={state?.updatedAt}>
              <InstanceContext.Provider value={instance.id}>
                <definition.Component data={state?.data} settings={settings} size={layout.size} updateSettings={updateSettings} />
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
