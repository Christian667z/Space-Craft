import { describe, expect, it } from "vitest";
import { emptyHistory, pushHistory, redo, undo } from "./history.js";
import { createProject } from "./project.js";

describe("history", () => {
  it("undoes and redoes a change", () => {
    const first = createProject("First");
    const second = createProject("Second");
    const history = pushHistory(emptyHistory, first);

    const undone = undo(history, second);
    expect(undone?.project.name).toBe("First");

    const redone = redo(undone!.history, undone!.project);
    expect(redone?.project.name).toBe("Second");
  });

  it("returns null when there is nothing to undo or redo", () => {
    expect(undo(emptyHistory, createProject())).toBeNull();
    expect(redo(emptyHistory, createProject())).toBeNull();
  });

  it("a new change clears the redo stack", () => {
    const a = createProject("A");
    const b = createProject("B");
    const c = createProject("C");
    const history = pushHistory(emptyHistory, a);
    const undone = undo(history, b)!;
    const nextHistory = pushHistory(undone.history, undone.project);
    expect(redo(nextHistory, c)).toBeNull();
  });
});
