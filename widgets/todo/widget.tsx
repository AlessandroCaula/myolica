import { useEffect, useState, type CSSProperties } from "react";
import { defineSettings, defineWidget, SIZES, TextButton } from "@myolica/sdk";
import { formatTasks, moveTask, parseTasks, type Task } from "./tasks";

const settings = defineSettings({
  tasks: {
    type: "string",
    default: "",
    label: "Tasks",
    multiline: true,
    description:
      'One task per line; "[x]" in front marks it done. You can also add, tick off, edit and drag tasks on the widget. ' +
      'Example: "[ ] Buy milk".',
  },
});

const MAX_TASK = 200;

/** A text field that looks like the text around it. */
const FIELD: CSSProperties = {
  minWidth: 0,
  flex: 1,
  padding: 0,
  border: 0,
  outline: "none",
  background: "transparent",
  color: "var(--text)",
  font: "inherit",
};

/** A task being edited: saved on Enter or when left, back unchanged on Escape. Emptied (or ×), it's deleted. */
function EditField(props: { text: string; onDone: (text: string) => void }) {
  return (
    <>
      <input
        type="text"
        defaultValue={props.text}
        maxLength={MAX_TASK}
        autoFocus
        aria-label="Task"
        style={FIELD}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.currentTarget.value = props.text;
          if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
        }}
        onBlur={(event) => props.onDone(event.currentTarget.value)}
      />
      {/* Pressing it would leave the field (and save it) first: keep the focus until the click. */}
      <button
        type="button"
        className="sdk-text-button sdk-muted"
        title="Delete task"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => props.onDone("")}
      >
        ×
      </button>
    </>
  );
}

export default defineWidget()({
  title: "To-do list",
  description: "Tasks you add, tick off and reorder in the panel.",
  // One list: a bigger panel shows more tasks, not bigger ones.
  sizes: SIZES.compactTall,
  defaultSize: "large",
  scale: false,
  settings,

  Component({ settings, updateSettings }) {
    /** Saved from here but not back as `settings` yet: shown meanwhile, so a tick shows at once. */
    const [pending, setPending] = useState<string>();
    const [error, setError] = useState<string>();
    const [editing, setEditing] = useState<number>();
    const [dragged, setDragged] = useState<number>();
    const [over, setOver] = useState<number>();
    const tasks = parseTasks(pending ?? settings.tasks);

    useEffect(() => {
      if (settings.tasks === pending) setPending(undefined);
    }, [settings.tasks]);

    const save = (next: readonly Task[]) => {
      const text = formatTasks(next);
      setPending(text);
      setError(undefined);
      updateSettings({ tasks: text }).catch((err: unknown) => {
        setPending(undefined);
        setError(err instanceof Error ? err.message : "Not saved");
      });
    };
    const change = (index: number, task: Task | undefined) =>
      save(task ? tasks.map((old, i) => (i === index ? task : old)) : tasks.filter((_, i) => i !== index));
    const finishEdit = (index: number, typed: string) => {
      setEditing(undefined);
      const task = tasks[index];
      const text = typed.trim();
      // (The task can be gone: deleted on another screen meanwhile.)
      if (task && text !== task.text) change(index, text ? { ...task, text } : undefined);
    };
    const endDrag = () => {
      setDragged(undefined);
      setOver(undefined);
    };
    const done = tasks.filter((task) => task.done).length;

    return (
      <div className="sdk-col" style={{ gap: 6, fontSize: 13 }}>
        <ul className="sdk-fill" style={{ margin: 0, padding: 0, listStyle: "none", overflowY: "auto" }}>
          {tasks.map((task, i) => {
            // Where the dragged task would land: above this one when it comes from below, else under it.
            const mark = dragged !== undefined && over === i && dragged !== i;
            const line = dragged !== undefined && dragged < i ? "-2px" : "2px";
            return (
              <li
                key={i}
                draggable={editing !== i}
                onDragStart={(event) => {
                  if (!event.dataTransfer) return;
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", task.text); // Firefox starts a drag only with data
                  setDragged(i);
                }}
                onDragOver={(event) => {
                  if (dragged === undefined) return;
                  event.preventDefault();
                  setOver(i);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragged !== undefined && dragged !== i) save(moveTask(tasks, dragged, i));
                  endDrag();
                }}
                onDragEnd={endDrag}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                  padding: "4px 0",
                  opacity: dragged === i ? 0.4 : 1,
                  boxShadow: mark ? `inset 0 ${line} 0 var(--accent)` : undefined,
                }}
              >
                <input
                  type="checkbox"
                  checked={task.done}
                  aria-label={task.done ? "Not done" : "Done"}
                  onChange={() => change(i, { ...task, done: !task.done })}
                  style={{ margin: "2px 0 0", accentColor: "var(--ok)", flex: "none" }}
                />
                {editing === i ? (
                  <EditField text={task.text} onDone={(text) => finishEdit(i, text)} />
                ) : (
                  <button
                    type="button"
                    className="sdk-text-button"
                    title="Click to edit, drag to move"
                    onClick={() => setEditing(i)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflowWrap: "anywhere",
                      color: task.done ? "var(--faint)" : undefined,
                      textDecoration: task.done ? "line-through" : undefined,
                    }}
                  >
                    {task.text}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {error && <small style={{ color: "var(--crit)" }}>{error}</small>}
        <div className="sdk-row" style={{ alignItems: "center", flexWrap: "wrap", paddingTop: 6, borderTop: "1px solid var(--border)" }}>
          <input
            type="text"
            placeholder="Add a task…"
            maxLength={MAX_TASK}
            aria-label="New task"
            style={{ ...FIELD, flexBasis: 80 }}
            onKeyDown={(event) => {
              const text = event.currentTarget.value.trim();
              if (event.key !== "Enter" || !text) return;
              save([...tasks, { text, done: false }]);
              event.currentTarget.value = "";
            }}
          />
          {done > 0 && (
            <span className="sdk-faint" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
              <TextButton onClick={() => save(tasks.filter((task) => !task.done))} title="Delete the ticked tasks">
                Clear {done} done
              </TextButton>
            </span>
          )}
        </div>
      </div>
    );
  },
});
