// Edit mode: the same grid as the dashboard, with a handle over each panel, a toolbar and dialogs.
// Edits go to a draft copy of this screen's board; nothing reaches the server until "Save", which saves
// it as the board for this grid size (creating it, on a screen size that had none).

import { useEffect, useRef, useState } from "react";
import { rememberedPart } from "../../sdk/settings";
import { withLayout } from "../../shared/boards";
import { messageOf } from "../../shared/errors";
import { arrange, type Layout, type PlacedWidget } from "../../shared/layout";
import type { DashboardConfig } from "../../shared/protocol";
import { saveLayout } from "../api";
import { isTyping } from "../dom";
import { Grid } from "../Grid";
import { ADD_EVENT } from "../menu";
import { gridArea } from "../Panel";
import { widgets } from "../registry";
import { showConfig } from "../store";
import type { SettingsSection } from "./DashboardSettingsDialog";
import { addWidget, moveWidgets, placementFor, rememberedSettings, removeWidget, updateWidget } from "./draft";
import { EditOverlay } from "./EditOverlay";
import { Gallery } from "./Gallery";
import { cellAt, clamp } from "./geometry";
import { SettingsDialog } from "./SettingsDialog";

/** What a removed widget's settings leave for the next one of its type: not its content (a note's text). */
const remember = (type: string, settings: Record<string, unknown>) =>
  rememberedPart(widgets[type]?.definition.settings, settings);

type OpenDialog = { kind: "gallery" } | { kind: "settings"; id: string };

/** A widget just added and still following the pointer, and the board as it was when it was added. */
type Placing = { id: string; board: readonly PlacedWidget[] };

export function Editor(props: {
  config: DashboardConfig;
  layout: Layout & { saved: boolean };
  /** Starts with the Add widget list open. */
  adding: boolean;
  /** Opens the dashboard's Settings dialog (it's App's: it also opens outside edit mode), maybe at a section. */
  onSettings: (section?: SettingsSection) => void;
  onClose: () => void;
}) {
  // The board as it was when editing started: a window resized meanwhile doesn't change what's being edited.
  const [original] = useState(props.layout);
  const [draft, setDraft] = useState<Layout>(original);
  const [dialog, setDialog] = useState<OpenDialog | undefined>(props.adding ? { kind: "gallery" } : undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [placing, setPlacing] = useState<Placing>();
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
      const next = withLayout(props.config, draft, remember);
      await saveLayout(next);
      showConfig(next);
      props.onClose();
    } catch (err) {
      setError(messageOf(err));
      setSaving(false);
    }
  };

  // A new widget starts in the first free spot, picked up: it follows the pointer until a click places it. It keeps
  // the settings of the last one of its type removed, if any.
  const add = (type: string) => {
    const entry = widgets[type];
    const spot = entry && placementFor(entry.definition, draft);
    if (spot) {
      const ids = props.config.widgets.map((w) => w.id);
      const removed = rememberedSettings(original, draft, type, props.config.lastSettings?.[type]);
      const next = addWidget(draft, type, spot, ids, removed && remember(type, removed));
      setDraft(next);
      setPlacing({ id: next.widgets.at(-1)!.id, board: next.widgets });
    }
    setDialog(undefined);
  };

  // While placing: the widget goes under the pointer (others make room, as when moving one); a click anywhere
  // places it, Esc puts it back in the first free spot. Listened to on the window, before anything else sees them.
  useEffect(() => {
    if (!placing) return;
    const widget = placing.board.find((w) => w.id === placing.id)!;
    let last = "";
    const onMove = (event: PointerEvent) => {
      const box = gridRef.current?.getBoundingClientRect();
      if (!box) return;
      const cell = cellAt(event.clientX, event.clientY, box, draft.grid);
      // Centred under the pointer, kept inside the grid.
      const x = clamp(cell.col - Math.floor((widget.w - 1) / 2), 0, draft.grid.columns - widget.w);
      const y = clamp(cell.row - Math.floor((widget.h - 1) / 2), 0, draft.grid.rows - widget.h);
      if (`${x},${y}` === last) return;
      last = `${x},${y}`;
      const arranged = arrange(placing.board, placing.id, { x, y, w: widget.w, h: widget.h }, draft.grid);
      if (arranged) setDraft((current) => moveWidgets(current, arranged));
    };
    const onPointerDown = (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation(); // the click only places: it must not also start dragging a widget
      setPlacing(undefined);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault(); // no beep in Myolica.app
      event.stopPropagation(); // not also "leave edit mode"
      setDraft((current) => moveWidgets(current, placing.board));
      setPlacing(undefined);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [placing]);

  // Esc leaves edit mode (an open dialog handles its own Esc first); Myolica.app's Add Widget ⌘N opens the list.
  useEffect(() => {
    const openGallery = () => {
      if (!placing) setDialog({ kind: "gallery" });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || dialog || placing || isTyping(event.target)) return;
      event.preventDefault(); // no beep in Myolica.app
      cancel();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(ADD_EVENT, openGallery);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(ADD_EVENT, openGallery);
    };
  }, [dialog, dirty, placing]);

  const editing = dialog?.kind === "settings" ? draft.widgets.find((w) => w.id === dialog.id) : undefined;
  const { columns, rows } = draft.grid;

  return (
    <>
      <Grid layout={draft} className={placing ? "grid-editing grid-placing" : "grid-editing"} gridRef={gridRef}>
        {/* Empty cells, so you can see where widgets can go. */}
        {Array.from({ length: columns * rows }, (_, i) => (
          <div
            key={`cell-${i}`}
            className="edit-cell"
            style={gridArea({ x: i % columns, y: Math.floor(i / columns), w: 1, h: 1 })}
          />
        ))}
        {draft.widgets.map((instance) => (
          <EditOverlay
            key={instance.id}
            instance={instance}
            layout={draft}
            gridRef={gridRef}
            lifted={instance.id === placing?.id}
            onArrange={(placed) => setDraft((current) => moveWidgets(current, placed))}
            onSettings={() => setDialog({ kind: "settings", id: instance.id })}
            onRemove={() => setDraft((current) => removeWidget(current, instance.id))}
          />
        ))}
      </Grid>

      <div className="edit-toolbar" role="toolbar" aria-label="Edit layout">
        <span className="sdk-muted">
          {placing
            ? "Click where it should go · Esc: first free spot"
            : original.saved
              ? `Drag to move · corner to resize · ${columns}×${rows} screen`
              : `New ${columns}×${rows} screen: saving gives it its own layout`}
        </span>
        <button type="button" onClick={() => props.onSettings()}>
          Settings
        </button>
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
          onOpenKeys={() => {
            // Its changes are already in the layout being edited: nothing is lost by closing it.
            setDialog(undefined);
            props.onSettings("api-keys");
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
    </>
  );
}
