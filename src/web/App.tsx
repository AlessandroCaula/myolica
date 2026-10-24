import { useEffect, useState } from "react";
import { isTyping } from "./dom";
import { Editor } from "./editor/Editor";
import { Grid } from "./Grid";
import { useConfig, useConnected } from "./store";

export function App() {
  const config = useConfig();
  const connected = useConnected();
  const [editing, setEditing] = useState(false);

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

  if (!config) return <div className="boot">Connecting…</div>;

  return (
    <>
      {editing ? <Editor config={config} onClose={() => setEditing(false)} /> : <Grid config={config} />}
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
