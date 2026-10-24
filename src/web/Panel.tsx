import { Component, memo, useMemo, useRef, type ReactNode } from "react";
import { InstanceContext } from "../sdk/context";
import { resolveSettings } from "../sdk/settings";
import type { WidgetInstance } from "../shared/protocol";
import { widgets } from "./registry";
import { useWidgetState } from "./store";
import { usePanelSize } from "./usePanelSize";

/** One grid cell: title bar + the widget, isolated so a failing widget never affects others. */
export const Panel = memo(function Panel({ instance }: { instance: WidgetInstance }) {
  const entry = widgets[instance.type];
  const state = useWidgetState(instance.id);
  const settings = useMemo(
    () => resolveSettings(entry?.definition.settings, instance.settings),
    [entry, instance.settings],
  );
  const bodyRef = useRef<HTMLDivElement>(null);
  const size = usePanelSize(bodyRef, { w: instance.w, h: instance.h });

  const style = {
    gridColumn: `${instance.x + 1} / span ${instance.w}`,
    gridRow: `${instance.y + 1} / span ${instance.h}`,
  };

  if (!entry) {
    return (
      <section className="panel" style={style}>
        <div className="panel-message">Unknown widget “{instance.type}”</div>
      </section>
    );
  }

  const { definition, hasServer } = entry;
  const title = instance.title === undefined ? definition.title : instance.title;
  const showChrome = definition.chrome !== false && title !== null;
  const waiting = hasServer && state?.data === undefined;

  return (
    <section className={showChrome ? "panel" : "panel panel-bare"} style={style}>
      {showChrome && (
        <header className="panel-header">
          <h2>{title}</h2>
          {state?.error && <span className="panel-status" title={state.error} />}
        </header>
      )}
      {/* data-tier/data-shape drive the CSS-only helpers (.sdk-hide-below-*, <Split>). */}
      <div className="panel-body" ref={bodyRef} data-tier={size?.tier} data-shape={size?.shape}>
        {!size ? null : waiting ? (
          <div className="panel-message">{state?.error ?? "Loading…"}</div>
        ) : (
          <WidgetBoundary resetKey={state?.updatedAt}>
            <InstanceContext.Provider value={instance.id}>
              <definition.Component data={state?.data} settings={settings} size={size} />
            </InstanceContext.Provider>
          </WidgetBoundary>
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
