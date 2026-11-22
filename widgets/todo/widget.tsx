import { defineSettings, defineWidget, messageOf, SIZES, TextButton } from "@myolica/sdk";
import { type CSSProperties, Fragment, useEffect, useRef, useState } from "react";
import { formatTasks, moveTask, parseTasks, type Task } from "./tasks";

const settings = defineSettings({
  // One task per line (see ./tasks.ts).
  tasks: { type: "string", default: "", hidden: true },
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

const ROW: CSSProperties = { display: "flex", alignItems: "flex-start", gap: 8, padding: "4px 0" };
const CHECKBOX: CSSProperties = { margin: "2px 0 0", accentColor: "var(--ok)", flex: "none" };

/** A task's text: done ones faded and crossed out, also while being edited. */
const taskText = (done: boolean): CSSProperties => ({
  flex: 1,
  minWidth: 0,
  overflowWrap: "anywhere",
  color: done ? "var(--faint)" : "var(--text)",
  textDecoration: done ? "line-through" : "none",
});

/**
 * A text field focused as soon as it appears, when `focus` (`autoFocus` works only while the page loads), with the
 * cursor after its text.
 */
function useFocused(focus = true) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current;
    if (!focus || !input) return;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }, []);
  return ref;
}

/**
 * Whether a key is one the task fields act on (Enter, Escape), marked as handled. Otherwise WebKit in Myolica.app hands
 * it back to macOS, which finds nothing to do with it and beeps.
 */
function handled(event: KeyboardEvent): boolean {
  if (event.key !== "Enter" && event.key !== "Escape") return false;
  event.preventDefault();
  return true;
}

/**
 * A task being edited. Leaving it saves it; Enter too, and opens a new task under it (`next`); Escape puts it back
 * unchanged. Emptied, it's deleted. (`onDone` can come more than once: the browser also sends "blur" when it removes
 * the field.)
 */
function EditField(props: { task: Task; onDone: (text: string, next?: boolean) => void }) {
  const ref = useFocused();
  return (
    <input
      ref={ref}
      type="text"
      defaultValue={props.task.text}
      maxLength={MAX_TASK}
      aria-label="Task"
      style={{ ...FIELD, ...taskText(props.task.done) }}
      onKeyDown={(event) => {
        if (!handled(event)) return;
        if (event.key === "Enter") props.onDone(event.currentTarget.value, true);
        else props.onDone(props.task.text);
      }}
      onBlur={(event) => props.onDone(event.currentTarget.value)}
    />
  );
}

/** Drag to reorder: the props for row `i`, which also show where the dragged row would land. */
function useReorder(onMove: (from: number, to: number) => void) {
  const [dragged, setDragged] = useState<number>();
  const [over, setOver] = useState<number>();
  const end = () => {
    setDragged(undefined);
    setOver(undefined);
  };
  return (i: number, text: string) => {
    // A line above this row when the dragged one comes from below, else under it.
    const line = dragged === undefined || over !== i || dragged === i ? undefined : dragged < i ? "-2px" : "2px";
    return {
      onDragStart: (event: DragEvent) => {
        if (!event.dataTransfer) return;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", text); // Firefox starts a drag only with data
        setDragged(i);
      },
      onDragOver: (event: DragEvent) => {
        if (dragged === undefined) return;
        event.preventDefault();
        setOver(i);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        if (dragged !== undefined && dragged !== i) onMove(dragged, i);
        end();
      },
      onDragEnd: end,
      style: { opacity: dragged === i ? 0.4 : 1, boxShadow: line && `inset 0 ${line} 0 var(--accent)` },
    };
  };
}

type DragProps = ReturnType<ReturnType<typeof useReorder>>;

/** One task: its box, its text (click to edit, drag to move) and, on hover, × to delete it. */
function TaskRow(props: {
  task: Task;
  editing: boolean;
  drag: DragProps;
  onToggle: () => void;
  onEdit: () => void;
  onDone: (text: string, next?: boolean) => void;
  onDelete: () => void;
}) {
  const { task, editing, drag } = props;
  return (
    <li className="sdk-hover" draggable={!editing} {...drag} style={{ ...ROW, ...drag.style }}>
      <input
        type="checkbox"
        checked={task.done}
        aria-label={task.done ? "Not done" : "Done"}
        onChange={props.onToggle}
        style={CHECKBOX}
      />
      {editing ? (
        <EditField task={task} onDone={props.onDone} />
      ) : (
        <button
          type="button"
          className="sdk-text-button"
          title="Click to edit, drag to move"
          onClick={props.onEdit}
          // Text you can type into, not a link: an I-beam, and no hover underline (sdk-text-button has one).
          style={{ ...taskText(task.done), cursor: "text" }}
        >
          {task.text}
        </button>
      )}
      <button
        type="button"
        className="sdk-text-button sdk-muted sdk-hover-only"
        title="Delete task"
        // On the task being edited, pressing it would first leave the field and save it: keep the focus. (Another
        // task being edited is saved as usual.)
        onMouseDown={(event) => editing && event.preventDefault()}
        onClick={props.onDelete}
      >
        ×
      </button>
    </li>
  );
}

/**
 * An empty task to type a new one into: Enter adds it and the next one opens under it. Enter on nothing, Escape or
 * leaving it closes it (`onClose`); text typed is added first, never lost.
 */
function NewTask(props: { focus: boolean; onAdd: (text: string) => void; onClose: () => void }) {
  const ref = useFocused(props.focus);
  /** Added with Enter: the next empty task replaces this one, and the "blur" sent as it's removed must not close that. */
  const replaced = useRef(false);
  const add = (input: HTMLInputElement) => {
    const text = input.value.trim();
    input.value = "";
    if (text) props.onAdd(text);
    return text;
  };
  return (
    <li style={ROW}>
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: disabled, so it can't be focused; it only lines the new row up with the others */}
      <input type="checkbox" disabled aria-hidden="true" style={{ ...CHECKBOX, opacity: 0.4 }} />
      <input
        ref={ref}
        type="text"
        placeholder="New task"
        maxLength={MAX_TASK}
        aria-label="New task"
        style={FIELD}
        onKeyDown={(event) => {
          if (!handled(event)) return;
          if (event.key === "Escape") event.currentTarget.value = "";
          if (event.key === "Enter" && add(event.currentTarget)) replaced.current = true;
          else event.currentTarget.blur();
        }}
        onBlur={(event) => {
          if (replaced.current) return;
          add(event.currentTarget);
          props.onClose();
        }}
      />
    </li>
  );
}

/**
 * The tasks, from the setting `saved`, and `update` to change and save them. Shown at once (a tick appears before
 * it's saved), saved in the order they're made, and each change starts from the latest list.
 */
function useTasks(saved: string, save: (patch: { tasks: string }) => Promise<void>) {
  /** Saved from here but not back as the setting yet: shown meanwhile. */
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<string>();
  const saving = useRef(Promise.resolve());
  const tasks = parseTasks(pending ?? saved);
  /** The list with every change made so far, also those made since this render (two changes in a row). */
  const latest = useRef(tasks);
  latest.current = tasks;

  useEffect(() => {
    if (saved === pending) setPending(undefined);
  }, [saved]);

  const update = (edit: (tasks: readonly Task[]) => Task[]) => {
    const next = edit(latest.current);
    latest.current = next;
    const text = formatTasks(next);
    setPending(text);
    setError(undefined);
    saving.current = saving.current
      .then(() => save({ tasks: text }))
      .catch((err: unknown) => {
        setPending(undefined);
        setError(messageOf(err));
      });
  };
  return { tasks, latest, update, error };
}

export default defineWidget()({
  title: "To-do list",
  description: "Tasks you add, tick off and reorder in the panel.",
  // One list: a bigger panel shows more tasks, not bigger ones.
  sizes: SIZES.compactTall,
  defaultSize: "large",
  settings,

  Component({ settings, updateSettings }) {
    const { tasks, latest, update, error } = useTasks(settings.tasks, updateSettings);
    const [editing, setEditingState] = useState<number>();
    /** The task being edited, also between renders: an edit ends once, whatever ends it first. */
    const editingNow = useRef<number | undefined>(undefined);
    /** Where a new task is being typed (from 0 to the end), if anywhere. */
    const [adding, setAdding] = useState<number>();
    const change = (index: number, task: Task | undefined) =>
      update((list) => (task ? list.map((old, i) => (i === index ? task : old)) : list.filter((_, i) => i !== index)));
    const reorder = useReorder((from, to) => update((list) => moveTask(list, from, to)));

    const setEditing = (index: number | undefined) => {
      editingNow.current = index;
      setEditingState(index);
    };
    const finishEdit = (index: number, typed: string, next?: boolean) => {
      if (editingNow.current !== index) return;
      setEditing(undefined);
      const task = latest.current[index];
      const text = typed.trim();
      // (The task can be gone: deleted on another screen meanwhile.)
      if (!task) return;
      if (text !== task.text) change(index, text ? { ...task, text } : undefined);
      if (next && text) setAdding(index + 1);
    };
    const deleteTask = (index: number) => {
      if (editingNow.current === index) setEditing(undefined);
      change(index, undefined);
    };
    const addTask = (at: number, text: string) => {
      update((list) => [...list.slice(0, at), { text, done: false }, ...list.slice(at)]);
      setAdding(at + 1);
    };
    /** The empty task at `at`: the one being typed is focused, and a new key makes it appear (and focus) again. */
    const newTask = (at: number) => (
      <NewTask
        key={adding === at ? `adding-${at}` : "end"}
        focus={adding === at}
        onAdd={(text) => addTask(at, text)}
        onClose={() => setAdding(undefined)}
      />
    );
    const done = tasks.filter((task) => task.done).length;

    return (
      <div className="sdk-col sdk-text-md" style={{ gap: 6 }}>
        <ul className="sdk-fill" style={{ margin: 0, padding: 0, listStyle: "none", overflowY: "auto" }}>
          {tasks.map((task, i) => (
            <Fragment key={i}>
              <TaskRow
                task={task}
                editing={editing === i}
                drag={reorder(i, task.text)}
                onToggle={() => change(i, { ...task, done: !task.done })}
                onEdit={() => setEditing(i)}
                onDone={(text, next) => finishEdit(i, text, next)}
                onDelete={() => deleteTask(i)}
              />
              {adding === i + 1 && i + 1 < tasks.length && newTask(i + 1)}
            </Fragment>
          ))}
          {/* Always an empty task at the end, to type a new one into. */}
          {newTask(tasks.length)}
        </ul>
        {error && <small style={{ color: "var(--crit)" }}>{error}</small>}
        {done > 0 && (
          <span className="sdk-faint sdk-text-sm" style={{ alignSelf: "flex-end" }}>
            <TextButton
              onClick={() => update((list) => list.filter((task) => !task.done))}
              title="Delete the ticked tasks"
            >
              Clear {done} done
            </TextButton>
          </span>
        )}
      </div>
    );
  },
});
