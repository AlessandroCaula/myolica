import { useEffect, useMemo, useState } from "react";
import { layoutFor } from "../shared/boards";
import { DEFAULT_THEME, type DashboardConfig } from "../shared/protocol";
import { isTyping } from "./dom";
import { DashboardSettingsDialog } from "./editor/DashboardSettingsDialog";
import { Editor } from "./editor/Editor";
import { Grid } from "./Grid";
import { useConfig, useConnected } from "./store";
import { useScreenGrid } from "./screen";
import { readStored, store } from "./storage";
import { setTheme } from "./theme";

export function App() {
  const config = useConfig();
  return config ? <Dashboard config={config} /> : <div className="boot">Connecting…</div>;
}

/** Sent by Myolica.app's menus (app/macos/main.swift) to open edit mode and the Settings dialog. */
const EDIT_EVENT = "myolica:edit";
const SETTINGS_EVENT = "myolica:settings";

// Not under the "myolica:" prefix of useStoredState: those keys are cleaned up with their widget instances.
const EDITED_KEY = "myolica-edited";

// Without storage, the hint shows again after a reload.
const hasEdited = () => readStored(EDITED_KEY) !== null;
const rememberEdited = () => store(EDITED_KEY, "1");

/** The board for this screen's size, shown as the dashboard or in edit mode. */
function Dashboard({ config }: { config: DashboardConfig }) {
  const connected = useConnected();
  const [editing, setEditing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [edited, setEdited] = useState(hasEdited);
  const grid = useScreenGrid(config);
  const layout = useMemo(() => layoutFor(config, grid), [config, grid]);
  const theme = config.settings?.theme ?? DEFAULT_THEME;
  useEffect(() => setTheme(theme), [theme]);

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

  // Settings opens over the dashboard or over edit mode (from its toolbar).
  useEffect(() => {
    const open = () => setSettingsOpen(true);
    window.addEventListener(SETTINGS_EVENT, open);
    return () => window.removeEventListener(SETTINGS_EVENT, open);
  }, []);

  return (
    <>
      {editing ? (
        <Editor config={config} layout={layout} onSettings={() => setSettingsOpen(true)} onClose={() => setEditing(false)} />
      ) : (
        <Grid layout={layout} />
      )}
      {settingsOpen && <DashboardSettingsDialog config={config} onClose={() => setSettingsOpen(false)} />}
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
