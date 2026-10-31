// Edit mode: the same grid as the dashboard, with a handle over each panel, a toolbar and dialogs.
// Edits go to a draft copy of this screen's board; nothing reaches the server until "Save", which saves
// it as the board for this grid size (creating it, on a screen size that had none).

import { useEffect, useRef, useState } from "react";
import { withLayout } from "../../shared/boards";
import type { Layout } from "../../shared/layout";
import type { DashboardConfig } from "../../shared/protocol";
import { isTyping } from "../dom";
import { Grid } from "../Grid";
import { gridArea } from "../Panel";
import { widgets } from "../registry";
import { showConfig } from "../store";
import { saveLayout } from "../api";
import { addWidget, moveWidgets, placementFor, removeWidget, updateWidget } from "./draft";
import { EditOverlay } from "./EditOverlay";
import { Gallery } from "./Gallery";
import { SettingsDialog } from "./SettingsDialog";

type OpenDialog = { kind: "gallery" } | { kind: "settings"; id: string };

export function Editor(props: { config: DashboardConfig; layout: Layout & { saved: boolean }; onClose: () => void }) {
  // The board as it was when editing started: a window resized meanwhile doesn't change what's being edited.
  const [original] = useState(props.layout);
  const [draft, setDraft] = useState<Layout>(original);
  const [dialog, setDialog] = useState<OpenDialog>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const gridRef = useRef<HTMLElement>(null);

  // The layout is a few hundred bytes, so comparing it as JSON on each render is cheap.
  const dirty = JSON.stringify(draft) !== JSON.stringify({ grid: original.grid, widgets: original.widgets });
  // A screen size without its own board shows the closest one: saving (even unchanged) gives it its own.
  const savable = dirty || !original.saved;

  const cancel = () => {
    if (!dirty || window.confirm("Discard your changes to the layout?")) props.onClose();
  };

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const next = withLayout(props.config, draft);
      await saveLayout(next);
      showConfig(next);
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
        return spot ? addWidget(current, type, spot, props.config.widgets.map((w) => w.id)) : current;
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
      <Grid layout={draft} className="grid-editing" gridRef={gridRef}>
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
            onArrange={(placed) => setDraft((current) => moveWidgets(current, placed))}
            onSettings={() => setDialog({ kind: "settings", id: instance.id })}
            onRemove={() => setDraft((current) => removeWidget(current, instance.id))}
          />
        ))}
      </Grid>

      <div className="edit-toolbar" role="toolbar" aria-label="Edit layout">
        <span className="sdk-muted">
          {original.saved
            ? `Drag to move · corner to resize · ${columns}×${rows} screen`
            : `New ${columns}×${rows} screen: saving gives it its own layout`}
        </span>
        <button type="button" onClick={() => setDialog({ kind: "gallery" })}>
          + Add widget
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button type="button" className="edit-primary" disabled={!savable || saving} onClick={save}>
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
