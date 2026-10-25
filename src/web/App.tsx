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

/** The board for this screen's size, shown as the dashboard or in edit mode. */
function Dashboard({ config }: { config: DashboardConfig }) {
  const connected = useConnected();
  const [editing, setEditing] = useState(false);
  const grid = useScreenGrid(config);
  const layout = useMemo(() => layoutFor(config, grid), [config, grid]);

  // "E" opens the editor — not while typing, and not with ⌘/Ctrl/Alt (those belong to the browser).
  useEffect(() => {
    if (editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
      if (plain && event.key.toLowerCase() === "e" && !isTyping(event.target)) setEditing(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editing]);

  return (
    <>
      {editing ? <Editor config={config} layout={layout} onClose={() => setEditing(false)} /> : <Grid layout={layout} />}
      {!editing && (
        // Invisible until the mouse reaches the top-right corner, so it never clutters the dashboard.
        <div className="edit-corner">
          <button type="button" className="edit-toggle" title="Edit layout (E)" onClick={() => setEditing(true)}>
            ✎ Edit
          </button>
        </div>
      )}
      {!connected && <div className="offline" title="Lost connection to the dashboard server" />}
    </>
  );
}
