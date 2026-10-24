// Edit mode: the same grid as the dashboard, with a handle over each panel, a toolbar and dialogs.
// Edits go to a draft copy of the layout; nothing reaches the server until "Save".

import { useEffect, useRef, useState } from "react";
import type { DashboardConfig } from "../../shared/protocol";
import { isTyping } from "../dom";
import { Grid } from "../Grid";
import { gridArea } from "../Panel";
import { widgets } from "../registry";
import { showConfig } from "../store";
import { saveLayout } from "../api";
import { addWidget, placementFor, removeWidget, updateWidget } from "./draft";
import { EditOverlay } from "./EditOverlay";
import { Gallery } from "./Gallery";
import { SettingsDialog } from "./SettingsDialog";

type OpenDialog = { kind: "gallery" } | { kind: "settings"; id: string };

export function Editor(props: { config: DashboardConfig; onClose: () => void }) {
  const [draft, setDraft] = useState(props.config);
  const [dialog, setDialog] = useState<OpenDialog>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const gridRef = useRef<HTMLElement>(null);

  // The layout is a few hundred bytes, so comparing it as JSON on each render is cheap.
  const dirty = JSON.stringify(draft) !== JSON.stringify(props.config);

  const cancel = () => {
    if (!dirty || window.confirm("Discard your changes to the layout?")) props.onClose();
  };

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await saveLayout(draft);
      showConfig(draft);
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  const add = (type: string) => {
    const entry = widgets[type];
    if (entry) {
      setDraft((current) => {
        const spot = placementFor(entry.definition, current);
        return spot ? addWidget(current, type, spot) : current;
      });
    }
    setDialog(undefined);
  };

  // Esc leaves edit mode (an open dialog handles its own Esc first).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !dialog && !isTyping(event.target)) cancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, dirty]);

  const editing = dialog?.kind === "settings" ? draft.widgets.find((w) => w.id === dialog.id) : undefined;
  const { columns, rows } = draft.grid;

  return (
    <>
      <Grid config={draft} className="grid-editing" gridRef={gridRef}>
        {/* Empty cells, so you can see where widgets can go. */}
        {Array.from({ length: columns * rows }, (_, i) => (
          <div key={`cell-${i}`} className="edit-cell" style={gridArea({ x: i % columns, y: Math.floor(i / columns), w: 1, h: 1 })} />
        ))}
        {draft.widgets.map((instance) => (
          <EditOverlay
            key={instance.id}
            instance={instance}
            layout={draft}
            gridRef={gridRef}
            onChange={(rect) => setDraft((current) => updateWidget(current, instance.id, rect))}
            onSettings={() => setDialog({ kind: "settings", id: instance.id })}
            onRemove={() => setDraft((current) => removeWidget(current, instance.id))}
          />
        ))}
      </Grid>

      <div className="edit-toolbar" role="toolbar" aria-label="Edit layout">
        <span className="sdk-muted">Drag to move · corner to resize</span>
        <button type="button" onClick={() => setDialog({ kind: "gallery" })}>
          + Add widget
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button type="button" className="edit-primary" disabled={!dirty || saving} onClick={save}>
          {saving ? "Saving…" : "Save"}
        </button>
        {error && <span className="edit-error">{error}</span>}
      </div>

      {dialog?.kind === "gallery" && <Gallery layout={draft} onAdd={add} onClose={() => setDialog(undefined)} />}
      {editing && (
        <SettingsDialog
          instance={editing}
          onChange={(patch) => setDraft((current) => updateWidget(current, editing.id, patch))}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  );
}
