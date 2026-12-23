import type {
  WorkflowAction,
  WorkflowCondition,
  WorkflowRun,
  WorkflowTrigger,
} from "./studio-automation";

/**
 * Logique pure du canvas de workflow : construction des nœuds/arêtes,
 * statuts d'exécution et réordonnancement par glisser-déposer.
 * L'interface (React Flow) ne fait que l'affichage.
 */

export type NodeStatus =
  | "idle"
  | "pending"
  | "success"
  | "failed"
  | "skipped";

export type GraphNodeData = {
  id: string;
  kind: "trigger" | "condition" | "action";
  label: string;
  subtitle: string;
  /** Index de l'action (0-based) pour les nœuds action. */
  index?: number;
  status: NodeStatus;
  attempts?: number;
};

export type GraphNode = { id: string; data: GraphNodeData };
export type GraphEdge = { id: string; source: string; target: string };

export const NODE_WIDTH = 240;
export const NODE_HEIGHT = 92;
const GAP = 44;

function statusFromLogs(
  run: WorkflowRun | null | undefined,
  step: number,
): { status: NodeStatus; attempts: number } {
  if (!run) return { status: "idle", attempts: 0 };
  const entries = run.logs.filter((log) => log.step === step);
  if (!entries.length) {
    return { status: run.status === "running" ? "pending" : "idle", attempts: 0 };
  }
  const last = entries[entries.length - 1];
  return {
    status: last.status === "success" ? "success" : last.status,
    attempts: entries.length,
  };
}

/** Construit le graphe visuel d'un workflow (trigger → condition → actions). */
export function buildWorkflowGraph(input: {
  trigger: WorkflowTrigger;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  lastRun?: WorkflowRun | null;
  actionLabels?: Record<string, string>;
}): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  const triggerStatus = statusFromLogs(input.lastRun, 0);
  nodes.push({
    id: "trigger",
    data: {
      id: "trigger",
      kind: "trigger",
      label: "Trigger",
      subtitle:
        input.trigger.type === "event"
          ? `Database event · ${input.trigger.event ?? "created"}`
          : input.trigger.type === "schedule"
            ? `Schedule · every ${input.trigger.everyMinutes ?? 60} min`
            : "Manual run",
      status:
        triggerStatus.status === "skipped" ? "idle" : triggerStatus.status,
      attempts: triggerStatus.attempts,
    },
  });

  if (input.conditions.length > 0) {
    const conditionStatus = statusFromLogs(input.lastRun, 0);
    nodes.push({
      id: "condition",
      data: {
        id: "condition",
        kind: "condition",
        label: `${input.conditions.length} condition(s)`,
        subtitle: input.conditions
          .map(
            (condition) =>
              `${condition.field} ${condition.operator}${condition.value ? ` ${condition.value}` : ""}`,
          )
          .join(" · ")
          .slice(0, 90),
        status:
          conditionStatus.status === "skipped"
            ? "skipped"
            : conditionStatus.status === "success"
              ? "success"
              : conditionStatus.status,
      },
    });
  }

  const chain: string[] = ["trigger"];
  if (input.conditions.length > 0) chain.push("condition");

  input.actions.forEach((action, index) => {
    const result = statusFromLogs(input.lastRun, index + 1);
    nodes.push({
      id: action.id,
      data: {
        id: action.id,
        kind: "action",
        label: input.actionLabels?.[action.type] ?? action.type,
        subtitle: `Action ${index + 1}`,
        index,
        status: result.status,
        attempts: result.attempts,
      },
    });
    chain.push(action.id);
  });

  for (let index = 0; index < chain.length - 1; index++) {
    edges.push({
      id: `${chain[index]}->${chain[index + 1]}`,
      source: chain[index],
      target: chain[index + 1],
    });
  }
  return { nodes, edges };
}

/** Positions par défaut : une colonne verticale centrée. */
export function layoutNodes(nodes: GraphNode[]): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};
  const x = 80;
  nodes.forEach((node, index) => {
    positions[node.id] = { x, y: 40 + index * (NODE_HEIGHT + GAP) };
  });
  return positions;
}

/** Réordonne les actions selon la position verticale des nœuds déplacés. */
export function reorderActionsByY(
  actions: WorkflowAction[],
  positions: Record<string, { y: number }>,
): WorkflowAction[] {
  return [...actions].sort((left, right) => {
    const leftY = positions[left.id]?.y ?? Number.MAX_SAFE_INTEGER;
    const rightY = positions[right.id]?.y ?? Number.MAX_SAFE_INTEGER;
    return leftY - rightY;
  });
}
