"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeProps,
  type Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type {
  WorkflowAction,
  WorkflowCondition,
  WorkflowRun,
  WorkflowTrigger,
} from "@/lib/studio-automation";
import {
  buildWorkflowGraph,
  isShortcutBlocked,
  layoutNodes,
  reorderActionsByY,
  type GraphNodeData,
} from "@/lib/workflow-graph";

const ACTION_LABELS: Record<string, string> = {
  create_record: "Create record",
  update_record: "Update record",
  delete_record: "Delete record",
  run_function: "Run function",
  send_http: "Send HTTP request",
  send_email: "Send email",
  log: "Log a message",
};

const KIND_ICONS: Record<string, string> = {
  trigger: "⚡",
  condition: "◇",
  action: "▣",
};

// L'enum Position n'est pas ré-exportée au runtime par @xyflow/react v13 :
// on utilise ses valeurs ("top"/"bottom"), identiques à celles du moteur.
const HANDLE_TOP = "top" as unknown as Position;
const HANDLE_BOTTOM = "bottom" as unknown as Position;

function WorkflowNode({ data, selected }: NodeProps) {
  const node = data as unknown as GraphNodeData;
  return (
    <div
      className={`wf-node wf-node-${node.kind} wf-node-status-${node.status}${selected ? " wf-node-selected" : ""}`}
    >
      <Handle type="target" position={HANDLE_TOP} />
      <span className="wf-node-icon">{KIND_ICONS[node.kind]}</span>
      <div className="wf-node-body">
        <strong>{node.label}</strong>
        <span>{node.subtitle}</span>
      </div>
      {node.attempts && node.attempts > 1 ? (
        <em className="wf-node-attempts">×{node.attempts}</em>
      ) : null}
      <span className={`wf-node-dot wf-node-dot-${node.status}`} />
      <Handle type="source" position={HANDLE_BOTTOM} />
    </div>
  );
}

const NODE_TYPES = { workflow: WorkflowNode };

/**
 * Canvas visuel du workflow : structure (glisser pour réordonner), sélection,
 * duplication/suppression, undo/redo, auto-layout et états d'exécution.
 * La configuration reste dans le formulaire (mode Advanced / panneau bas).
 */
export default function WorkflowCanvas({
  workflowId,
  trigger,
  conditions,
  actions,
  lastRun,
  selectedActionId,
  onChangeActions,
  onSelectAction,
  onAddAction,
}: {
  workflowId: string;
  trigger: WorkflowTrigger;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  lastRun?: WorkflowRun | null;
  selectedActionId: string | null;
  onChangeActions: (actions: WorkflowAction[]) => void;
  onSelectAction: (id: string | null) => void;
  onAddAction: () => void;
}) {
  const storageKey = `spacecraft:wf:${workflowId}`;
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>(
    {},
  );
  const [past, setPast] = useState<WorkflowAction[][]>([]);
  const [future, setFuture] = useState<WorkflowAction[][]>([]);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(
    null,
  );

  const graph = useMemo(
    () =>
      buildWorkflowGraph({
        trigger,
        conditions,
        actions,
        lastRun: lastRun ?? null,
        actionLabels: ACTION_LABELS,
      }),
    [trigger, conditions, actions, lastRun],
  );
  const defaults = useMemo(() => layoutNodes(graph.nodes), [graph.nodes]);

  // Positions : sauvegardées localement, complétées par l'auto-layout.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const saved = raw ? (JSON.parse(raw) as Record<string, { x: number; y: number }>) : {};
      setPositions({ ...defaults, ...saved });
    } catch {
      setPositions(defaults);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const persist = (next: Record<string, { x: number; y: number }>) => {
    setPositions(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // stockage indisponible
    }
  };

  const commit = useCallback(
    (next: WorkflowAction[]) => {
      setPast((history) => [...history.slice(-30), actions]);
      setFuture([]);
      onChangeActions(next);
    },
    [actions, onChangeActions],
  );

  const undo = useCallback(() => {
    setPast((history) => {
      if (!history.length) return history;
      const previous = history[history.length - 1];
      setFuture((next) => [actions, ...next]);
      onChangeActions(previous);
      return history.slice(0, -1);
    });
  }, [actions, onChangeActions]);

  const redo = useCallback(() => {
    setFuture((next) => {
      if (!next.length) return next;
      const [entry, ...rest] = next;
      setPast((history) => [...history, actions]);
      onChangeActions(entry);
      return rest;
    });
  }, [actions, onChangeActions]);

  const duplicate = useCallback(
    (id: string) => {
      const index = actions.findIndex((action) => action.id === id);
      if (index === -1) return;
      const source = actions[index];
      const copy: WorkflowAction = {
        ...source,
        id: `act_${Math.random().toString(36).slice(2, 10)}`,
        config: JSON.parse(JSON.stringify(source.config)) as Record<string, unknown>,
      };
      commit([
        ...actions.slice(0, index + 1),
        copy,
        ...actions.slice(index + 1),
      ]);
    },
    [actions, commit],
  );

  const remove = useCallback(
    (id: string) => {
      if (actions.length <= 1) return;
      commit(actions.filter((action) => action.id !== id));
    },
    [actions, commit],
  );

  // Clavier : Ctrl+Z / Ctrl+Y / Ctrl+D / Suppr.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      // Ne jamais voler les raccourcis d'un champ texte (Ctrl+Z = annuler la saisie).
      if (isShortcutBlocked(event.target as HTMLElement | null)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
        if (!selectedActionId) return;
        event.preventDefault();
        duplicate(selectedActionId);
      } else if (event.key === "Delete" && selectedActionId) {
        event.preventDefault();
        remove(selectedActionId);
      } else if (event.key === "Escape") {
        setMenu(null);
        onSelectAction(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo, duplicate, remove, selectedActionId, onSelectAction]);

  const nodes: Node[] = graph.nodes.map((node) => ({
    id: node.id,
    type: "workflow",
    position: positions[node.id] ?? defaults[node.id],
    data: node.data as unknown as Record<string, unknown>,
    selected: node.data.kind === "action" && node.id === selectedActionId,
    draggable: node.data.kind === "action",
  }));
  const edges: Edge[] = graph.edges.map((edge) => ({
    ...edge,
    type: "smoothstep",
    animated: lastRun?.status === "running",
  }));

  const onNodesChange = (changes: NodeChangeset) => {
    // v13 : le changeset s'applique aux nœuds courants.
    const applied = changes.applyTo(nodes);
    const next = { ...positions };
    let moved = false;
    for (const node of applied) {
      const position = node.position;
      if (
        !next[node.id] ||
        next[node.id].x !== position.x ||
        next[node.id].y !== position.y
      ) {
        next[node.id] = position;
        moved = true;
      }
    }
    if (moved) setPositions(next);
  };

  const onNodeDragStop = (_event: unknown, node: Node) => {
    if (node.data && (node.data as unknown as GraphNodeData).kind !== "action") {
      return;
    }
    const next = { ...positions };
    // Le nœud déplacé est déjà dans positions via onNodesChange.
    const reordered = reorderActionsByY(actions, { ...next, [node.id]: node.position });
    persist({ ...next, [node.id]: node.position });
    const changed = reordered.some(
      (action, index) => action.id !== actions[index]?.id,
    );
    if (changed) commit(reordered);
  };

  return (
    <div className="wf-canvas" onContextMenu={(event) => event.preventDefault()}>
      <div className="wf-canvas-toolbar">
        <span className="wf-canvas-title">Visual builder</span>
        <button type="button" className="db-btn" onClick={undo} disabled={!past.length}>
          ↶ Undo
        </button>
        <button type="button" className="db-btn" onClick={redo} disabled={!future.length}>
          ↷ Redo
        </button>
        <button
          type="button"
          className="db-btn"
          onClick={() => persist({ ...defaults })}
        >
          Auto layout
        </button>
        <button type="button" className="db-btn" onClick={onAddAction}>
          + Add action
        </button>
        <span className="wf-canvas-legend">
          <i className="wf-node-dot wf-node-dot-success" /> success
          <i className="wf-node-dot wf-node-dot-failed" /> error
          <i className="wf-node-dot wf-node-dot-skipped" /> skipped
        </span>
      </div>
      <div className="wf-canvas-flow">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          onNodeDragStop={onNodeDragStop}
          onNodeClick={(_event, node) => {
            if ((node.data as unknown as GraphNodeData).kind === "action") {
              onSelectAction(node.id);
            } else {
              onSelectAction(null);
            }
          }}
          onPaneClick={() => {
            setMenu(null);
            onSelectAction(null);
          }}
          onNodeContextMenu={(event, node) => {
            if ((node.data as unknown as GraphNodeData).kind !== "action") return;
            event.preventDefault();
            onSelectAction(node.id);
            setMenu({
              id: node.id,
              x: event.clientX,
              y: event.clientY,
            });
          }}
          nodesConnectable={false}
          elementsSelectable
          fitView
          minZoom={0.3}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={22} size={1} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeStrokeWidth={2} />
        </ReactFlow>
      </div>
      {menu && (
        <div
          className="wf-context-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
        >
          <button
            type="button"
            onClick={() => {
              duplicate(menu.id);
              setMenu(null);
            }}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="wf-context-danger"
            onClick={() => {
              remove(menu.id);
              setMenu(null);
            }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
