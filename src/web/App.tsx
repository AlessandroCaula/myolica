import { useEffect, useMemo, useState } from "react";
import { layoutFor } from "../shared/boards";
import type { DashboardConfig } from "../shared/protocol";
import { isTyping } from "./dom";
import { Editor } from "./editor/Editor";
import { Grid } from "./Grid";
import { useConfig, useConnected } from "./store";
import { useScreenGrid } from "./screen";

export function App() {
  const config = useConfig();
  return config ? <Dashboard config={config} /> : <div className="boot">Connecting…</div>;
}

/** Sent by Myolica.app's menus (app/macos/main.swift) to open edit mode. */
const EDIT_EVENT = "myolica:edit";

// Not under the "myolica:" prefix of useStoredState: those keys are cleaned up with their widget instances.
const EDITED_KEY = "myolica-edited";

function hasEdited() {
  try {
    return localStorage.getItem(EDITED_KEY) !== null;
  } catch {
    return false;
  }
}

function rememberEdited() {
  try {
    localStorage.setItem(EDITED_KEY, "1");
  } catch {
    // Storage can be unavailable (private mode): the hint then shows again after a reload.
  }
}

/** The board for this screen's size, shown as the dashboard or in edit mode. */
function Dashboard({ config }: { config: DashboardConfig }) {
  const connected = useConnected();
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(hasEdited);
  const grid = useScreenGrid(config);
  const layout = useMemo(() => layoutFor(config, grid), [config, grid]);

  const edit = () => {
    setEditing(true);
    if (!edited) {
      setEdited(true);
      rememberEdited();
    }
  };

  // "E" opens the editor — not while typing, and not with ⌘/Ctrl/Alt (those belong to the browser).
  // Myolica.app's menus (Edit Layout ⌘E, which also works in text fields) send the `myolica:edit` event instead.
  useEffect(() => {
    if (editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
      if (plain && event.key.toLowerCase() === "e" && !isTyping(event.target)) edit();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(EDIT_EVENT, edit);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(EDIT_EVENT, edit);
    };
  }, [editing, edited]);

  return (
    <>
      {editing ? <Editor config={config} layout={layout} onClose={() => setEditing(false)} /> : <Grid layout={layout} />}
      {!editing && (
        // Invisible until the mouse reaches the top-right corner, so it never clutters the dashboard. Until
        // edit mode was opened once in this browser it stays visible and names the key, so it can be found.
        <div className={edited ? "edit-corner" : "edit-corner edit-hint"}>
          <button type="button" className="edit-toggle" title="Edit layout (E)" onClick={edit}>
            {edited ? "✎ Edit" : "✎ Edit layout · E"}
          </button>
        </div>
      )}
      {!connected && <div className="offline" title="Lost connection to the dashboard server" />}
    </>
  );
}
