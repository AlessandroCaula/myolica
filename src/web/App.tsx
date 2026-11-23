import { useEffect, useMemo, useState } from "react";
import { readStored, store } from "../sdk/storage";
import { boardFor } from "../shared/boards";
import type { DashboardConfig } from "../shared/protocol";
import { isTyping } from "./dom";
import { DashboardSettingsDialog, type SettingsSection } from "./editor/DashboardSettingsDialog";
import { Editor } from "./editor/Editor";
import { Grid } from "./Grid";
import { ADD_EVENT, EDIT_EVENT, SETTINGS_EVENT, tellAppEditing, tellAppReady } from "./menu";
import { useScreenGrid } from "./screen";
import { useConfig, useConnected, useLayoutError } from "./store";
import { Tooltip } from "./Tooltip";
import { showTextSize } from "./text-size";
import { showTheme } from "./theme";

export function App() {
  const config = useConfig();
  const layoutError = useLayoutError();
  if (layoutError) {
    // The server is running but can't use the file: say why and where, so it can be fixed (this page then
    // switches to the dashboard by itself once the file is fixed).
    return (
      <div className="boot">
        <div className="layout-error">
          <h1>Your layout couldn't be loaded</h1>
          <p>{layoutError.message}</p>
          <p className="layout-error-note">File: {layoutError.file}</p>
          <p className="layout-error-note">
            Nothing was changed. Fix or replace the file and the dashboard comes back on its own.
          </p>
        </div>
      </div>
    );
  }
  return config ? <Dashboard config={config} /> : <div className="boot">Connecting…</div>;
}

// Not under the "myolica:" prefix of useStoredState: those keys are cleaned up with their widget instances.
const EDITED_KEY = "myolica-edited";

// Without storage, the hint shows again after a reload.
const hasEdited = () => readStored(EDITED_KEY) !== undefined;
const rememberEdited = () => store(EDITED_KEY, true);

/** The board for this screen's size, shown as the dashboard or in edit mode. */
function Dashboard({ config }: { config: DashboardConfig }) {
  const connected = useConnected();
  /** Edit mode, and whether it opened with the Add widget list. */
  const [editing, setEditing] = useState<"layout" | "add">();
  /** Settings, when open, and the section it opened at (the API keys, from a widget's settings). */
  const [settingsOpen, setSettingsOpen] = useState<{ section?: SettingsSection }>();
  const [edited, setEdited] = useState(hasEdited);
  const grid = useScreenGrid(config);
  const layout = useMemo(() => boardFor(config, grid), [config, grid]);
  useEffect(() => {
    showTheme(config.settings);
    showTextSize(config.settings);
  }, [config.settings]);

  const edit = (start: "layout" | "add" = "layout") => {
    setEditing(start);
    if (!edited) {
      setEdited(true);
      rememberEdited();
    }
  };

  // "E" opens the editor — not while typing, and not with ⌘/Ctrl/Alt (those belong to the browser).
  // Myolica.app's menus (Edit Layout ⌘E, which also works in text fields) send the `myolica:edit` event instead,
  // and Add Widget ⌘N the add event (in edit mode, the editor handles that one itself).
  useEffect(() => {
    if (editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!plain || event.key.toLowerCase() !== "e" || isTyping(event.target)) return;
      event.preventDefault(); // handled: in Myolica.app, an unhandled key makes macOS beep
      edit();
    };
    const onEdit = () => edit();
    const onAdd = () => edit("add");
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(EDIT_EVENT, onEdit);
    window.addEventListener(ADD_EVENT, onAdd);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(EDIT_EVENT, onEdit);
      window.removeEventListener(ADD_EVENT, onAdd);
    };
  }, [editing, edited]);

  // Settings opens over the dashboard or over edit mode (from its toolbar).
  useEffect(() => {
    const open = () => setSettingsOpen({});
    window.addEventListener(SETTINGS_EVENT, open);
    return () => window.removeEventListener(SETTINGS_EVENT, open);
  }, []);

  // Myolica.app: menu events can come once the listeners above are set; unsaved work open keeps the page when its
  // window closes. Both end with the dashboard (a layout error replaces it).
  useEffect(() => {
    tellAppReady(true);
    return () => tellAppReady(false);
  }, []);
  useEffect(() => {
    tellAppEditing(Boolean(editing || settingsOpen));
    return () => tellAppEditing(false);
  }, [editing, settingsOpen]);

  return (
    <>
      {editing ? (
        <Editor
          config={config}
          layout={layout}
          adding={editing === "add"}
          onSettings={(section) => setSettingsOpen({ section })}
          onClose={() => setEditing(undefined)}
        />
      ) : (
        <Grid layout={layout} />
      )}
      {settingsOpen && (
        <DashboardSettingsDialog
          config={config}
          section={settingsOpen.section}
          onImported={() => setEditing(undefined)}
          onClose={() => setSettingsOpen(undefined)}
        />
      )}
      {!editing && (
        // Invisible until the mouse reaches the top-right corner, so it never clutters the dashboard. Until
        // edit mode was opened once in this browser it stays visible and names the key, so it can be found.
        <div className={edited ? "edit-corner" : "edit-corner edit-hint"}>
          <button type="button" className="edit-toggle" title="Edit layout (E)" onClick={() => edit()}>
            {edited ? "✎ Edit" : "✎ Edit layout · E"}
          </button>
        </div>
      )}
      <Tooltip />
      {!connected && <div className="offline" title="Lost connection to the dashboard server" />}
    </>
  );
}
