import { describe, expect, it } from "vitest";
import {
  buildWorkflowGraph,
  layoutNodes,
  reorderActionsByY,
} from "./workflow-graph";
import type { WorkflowAction, WorkflowRun } from "./studio-automation";

const actions: WorkflowAction[] = [
  { id: "a1", type: "log", config: {} },
  { id: "a2", type: "send_email", config: {} },
];

const run: WorkflowRun = {
  id: "run_1",
  workflowId: "wf_1",
  status: "failed",
  trigger: {},
  attempts: 3,
  startedAt: "2026-12-22T10:00:00.000Z",
  finishedAt: "2026-12-22T10:00:01.000Z",
  logs: [
    {
      step: 0,
      action: "condition",
      status: "skipped",
      attempt: 0,
      durationMs: 0,
      message: "Condition not met",
    },
    {
      step: 1,
      action: "log",
      status: "failed",
      attempt: 1,
      durationMs: 3,
      message: "boom",
    },
    {
      step: 1,
      action: "log",
      status: "success",
      attempt: 2,
      durationMs: 2,
      message: "ok after retry",
    },
    {
      step: 2,
      action: "send_email",
      status: "skipped",
      attempt: 0,
      durationMs: 0,
      message: "Skipped after a failed action",
    },
  ],
};

describe("workflow graph", () => {
  it("builds a chained graph (trigger → condition → actions)", () => {
    const graph = buildWorkflowGraph({
      trigger: { type: "event", tableId: "tbl_1", event: "created" },
      conditions: [{ field: "record.email", operator: "exists" }],
      actions,
      actionLabels: { log: "Log", send_email: "Send email" },
    });
    expect(graph.nodes.map((node) => node.id)).toEqual([
      "trigger",
      "condition",
      "a1",
      "a2",
    ]);
    expect(graph.edges).toEqual([
      { id: "trigger->condition", source: "trigger", target: "condition" },
      { id: "condition->a1", source: "condition", target: "a1" },
      { id: "a1->a2", source: "a1", target: "a2" },
    ]);
    expect(graph.nodes[0].data.subtitle).toContain("created");
    expect(graph.nodes[2].data.label).toBe("Log");
  });

  it("derives execution statuses from the last run", () => {
    const graph = buildWorkflowGraph({
      trigger: { type: "manual" },
      conditions: [{ field: "record.email", operator: "exists" }],
      actions,
      lastRun: run,
    });
    const byId = Object.fromEntries(graph.nodes.map((node) => [node.id, node.data]));
    expect(byId.trigger.status).toBe("idle");
    expect(byId.condition.status).toBe("skipped");
    expect(byId.a1.status).toBe("success");
    expect(byId.a1.attempts).toBe(2);
    expect(byId.a2.status).toBe("skipped");
  });

  it("lays nodes out vertically and reorders actions by y", () => {
    const graph = buildWorkflowGraph({
      trigger: { type: "manual" },
      conditions: [],
      actions,
    });
    const positions = layoutNodes(graph.nodes);
    expect(positions.trigger.y).toBeLessThan(positions.a1.y);
    expect(positions.a1.y).toBeLessThan(positions.a2.y);

    const reordered = reorderActionsByY(actions, {
      a1: { y: 500 },
      a2: { y: 100 },
    });
    expect(reordered.map((action) => action.id)).toEqual(["a2", "a1"]);
  });
});
