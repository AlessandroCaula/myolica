// The tasks as they're saved: one per line, like a Markdown checklist ("[ ] Buy milk", "[x] Call Anna"), so the
// layout file stays readable and the settings form can edit them as plain text. A line without a box is a task to do.

export interface Task {
  text: string;
  done: boolean;
}

/** "[x] ", "[ ] ", also after a Markdown "- " (a pasted checklist); a space (or the line's end) must follow. */
const BOX = /^(?:[-*]\s+)?\[([ xX])\](?:\s+|$)/;

export function parseTasks(text: string): Task[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const box = BOX.exec(line);
      return box ? { text: line.slice(box[0].length), done: box[1] !== " " } : { text: line, done: false };
    })
    .filter((task) => task.text);
}

export const formatTasks = (tasks: readonly Task[]): string =>
  tasks.map((task) => `${task.done ? "[x]" : "[ ]"} ${task.text.replace(/\s+/g, " ").trim()}`).join("\n");

/** The list with one task moved from `from` to `to`. */
export function moveTask(tasks: readonly Task[], from: number, to: number): Task[] {
  const next = [...tasks];
  const [task] = next.splice(from, 1);
  next.splice(to, 0, task!);
  return next;
}
