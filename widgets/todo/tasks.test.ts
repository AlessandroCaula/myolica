import { describe, expect, test } from "bun:test";
import { formatTasks, moveTask, parseTasks } from "./tasks";

describe("parseTasks", () => {
  test("reads a checklist", () => {
    expect(parseTasks("[ ] Buy milk\n[x] Call the dentist\n[X] Water the plants")).toEqual([
      { text: "Buy milk", done: false },
      { text: "Call the dentist", done: true },
      { text: "Water the plants", done: true },
    ]);
  });

  test("a line without a box is a task to do; empty lines and boxes are skipped", () => {
    expect(parseTasks("Buy milk\n\n  \n[ ]\n[x] ")).toEqual([{ text: "Buy milk", done: false }]);
  });

  test("reads a pasted Markdown checklist", () => {
    expect(parseTasks("- [ ] One\n* [x] Two")).toEqual([
      { text: "One", done: false },
      { text: "Two", done: true },
    ]);
  });

  test("text that only looks like a list stays as it is", () => {
    expect(parseTasks("-20% sale\n[x]ray")).toEqual([
      { text: "-20% sale", done: false },
      { text: "[x]ray", done: false },
    ]);
  });
});

describe("formatTasks", () => {
  test("writes every task with its box, one per line", () => {
    expect(
      formatTasks([
        { text: "Buy milk", done: false },
        { text: "Call", done: true },
      ]),
    ).toBe("[ ] Buy milk\n[x] Call");
  });

  test("a task stays on one line", () => {
    expect(formatTasks([{ text: "Buy\nmilk  now", done: false }])).toBe("[ ] Buy milk now");
  });

  test("written tasks are read back the same", () => {
    const tasks = [
      { text: "[x] looks done", done: false },
      { text: "Done", done: true },
    ];
    expect(parseTasks(formatTasks(tasks))).toEqual(tasks);
  });
});

test("moveTask moves one task and keeps the others in order", () => {
  const tasks = ["a", "b", "c", "d"].map((text) => ({ text, done: false }));
  expect(moveTask(tasks, 3, 0).map((t) => t.text)).toEqual(["d", "a", "b", "c"]);
  expect(moveTask(tasks, 0, 2).map((t) => t.text)).toEqual(["b", "c", "a", "d"]);
  expect(tasks.map((t) => t.text)).toEqual(["a", "b", "c", "d"]);
});
