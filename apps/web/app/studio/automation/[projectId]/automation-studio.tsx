"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  ActionType,
  ConditionOperator,
  Workflow,
  WorkflowCondition,
  WorkflowRun,
  WorkflowTrigger,
} from "@/lib/studio-automation";
import WorkflowCanvas from "./workflow-canvas";

type TableOption = {
  id: string;
  name: string;
  columns: { key: string; label: string }[];
};
type FunctionOption = { id: string; name: string };

type ActionDraft = {
  id: string;
  type: ActionType;
  retries: number;
  config: Record<string, string>;
};

type Draft = {
  name: string;
  enabled: boolean;
  trigger: WorkflowTrigger;
  conditions: WorkflowCondition[];
  actions: ActionDraft[];
};

const ACTION_LABELS: Record<ActionType, string> = {
  create_record: "Create record",
  update_record: "Update record",
  delete_record: "Delete record",
  run_function: "Run function",
  send_http: "Send HTTP request",
  send_email: "Send email",
  log: "Log a message",
};

const ACTION_ICONS: Record<ActionType, string> = {
  create_record: "＋",
  update_record: "✎",
  delete_record: "✕",
  run_function: "ƒ",
  send_http: "↗",
  send_email: "✉",
  log: "▤",
};

const OPERATORS: ConditionOperator[] = [
  "equals",
  "not_equals",
  "contains",
  "gt",
  "lt",
  "exists",
];

function actionId(): string {
  return `act_${Math.random().toString(36).slice(2, 10)}`;
}

/** Menu d'insertion des variables disponibles dans un champ template. */
function VariableMenu({
  variables,
  onPick,
}: {
  variables: string[];
  onPick: (variable: string) => void;
}) {
  if (!variables.length) return null;
  return (
    <details className="wf-vars">
      <summary>+ variable</summary>
      <div className="wf-vars-list">
        {variables.map((variable) => (
          <button
            key={variable}
            type="button"
            onClick={() => onPick(variable)}
          >
            {`{{${variable}}}`}
          </button>
        ))}
      </div>
    </details>
  );
}

function configToStrings(config: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(config)) {
    result[key] =
      typeof value === "string" ? value : JSON.stringify(value, null, 2);
  }
  return result;
}

function toDraft(workflow?: Workflow): Draft {
  if (!workflow) {
    return {
      name: "New workflow",
      enabled: true,
      trigger: { type: "manual" },
      conditions: [],
      actions: [
        {
          id: actionId(),
          type: "log",
          retries: 0,
          config: { message: "Hello from {{recordId}}" },
        },
      ],
    };
  }
  return {
    name: workflow.name,
    enabled: workflow.enabled,
    trigger: { ...workflow.trigger },
    conditions: workflow.conditions.map((condition) => ({ ...condition })),
    actions: workflow.actions.map((action) => ({
      id: action.id,
      type: action.type,
      retries: action.retries ?? 0,
      config: configToStrings(action.config),
    })),
  };
}

function parseJson(value: string, label: string): unknown {
  if (!value.trim()) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    throw new Error(`${label} is not valid JSON`);
  }
}

function buildActionConfig(action: ActionDraft): Record<string, unknown> {
  const config = action.config;
  switch (action.type) {
    case "create_record":
      return {
        tableId: config.tableId ?? "",
        data: parseJson(config.data ?? "{}", "Record data") ?? {},
      };
    case "update_record":
      return {
        tableId: config.tableId ?? "",
        recordId: config.recordId ?? "",
        data: parseJson(config.data ?? "{}", "Record data") ?? {},
      };
    case "delete_record":
      return { tableId: config.tableId ?? "", recordId: config.recordId ?? "" };
    case "run_function":
      return {
        functionId: config.functionId ?? "",
        params: parseJson(config.params ?? "{}", "Function params") ?? {},
      };
    case "send_http":
      return {
        url: config.url ?? "",
        method: config.method ?? "GET",
        headers: parseJson(config.headers ?? "{}", "Headers") ?? {},
        body: config.body ?? "",
      };
    case "send_email":
      return {
        to: config.to ?? "",
        subject: config.subject ?? "",
        html: config.html ?? "",
        text: config.text ?? "",
      };
    case "log":
      return { message: config.message ?? "" };
    default:
      return {};
  }
}

/**
 * Automation Studio : workflows déclenchables (manuel, événement, planifié),
 * conditions, actions réelles, exécution avec retries et journal.
 */
export default function AutomationStudio({
  projectId,
  projectName,
  initialWorkflows,
  initialRuns,
  tables,
  functions,
}: {
  projectId: string;
  projectName: string;
  initialWorkflows: Workflow[];
  initialRuns: WorkflowRun[];
  tables: TableOption[];
  functions: FunctionOption[];
}) {
  const [workflows, setWorkflows] = useState(initialWorkflows);
  const [runs, setRuns] = useState(initialRuns);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialWorkflows[0]?.id ?? null,
  );
  const [draft, setDraft] = useState<Draft>(() => toDraft(initialWorkflows[0]));
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedRun, setExpandedRun] = useState<string | null>(null);
  const [runPayload, setRunPayload] = useState(
    '{\n  "record": { "id": "rec_example", "data": { "status": "paid" } }\n}',
  );
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<"visual" | "advanced">("visual");
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);

  const lastRun = selectedId
    ? runs.find((run) => run.workflowId === selectedId)
    : undefined;

  const focusAction = (id: string) => {
    setSelectedActionId(id);
    setCollapsed((current) => ({ ...current, [id]: false }));
    window.setTimeout(() => {
      document
        .getElementById(`wf-action-${id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 30);
  };

  // Variables disponibles dans les templates du workflow courant.
  const variables: string[] = (() => {
    const list = ["recordId", "trigger.type", "trigger.event", "run.id"];
    const triggerTable = draft.trigger.tableId
      ? tables.find((table) => table.id === draft.trigger.tableId)
      : undefined;
    for (const column of triggerTable?.columns ?? []) {
      list.push(`record.${column.key}`);
    }
    return list;
  })();

  const api = async <T,>(url: string, init?: RequestInit): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(`/api/studio/automation/${projectId}${url}`, {
        headers: { "content-type": "application/json" },
        ...init,
      });
    } catch {
      throw new Error("Could not reach the server. Try again.");
    }
    const data = (await response.json().catch(() => null)) as
      | (T & { message?: string })
      | null;
    if (!response.ok || !data) {
      throw new Error(data?.message ?? `Request failed (HTTP ${response.status})`);
    }
    return data;
  };

  const select = (workflow: Workflow) => {
    setSelectedId(workflow.id);
    setDraft(toDraft(workflow));
    setCreating(false);
    setError(null);
  };

  const startCreate = () => {
    setCreating(true);
    setSelectedId(null);
    setDraft(toDraft());
    setError(null);
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const actions = draft.actions.map((action) => ({
        id: action.id,
        type: action.type,
        retries: action.retries,
        config: buildActionConfig(action),
      }));
      const body = JSON.stringify({
        name: draft.name,
        enabled: draft.enabled,
        trigger: draft.trigger,
        conditions: draft.conditions,
        actions,
      });
      const isNew = creating || !selectedId;
      const data = isNew
        ? await api<{ workflow: Workflow }>("/workflows", { method: "POST", body })
        : await api<{ workflow: Workflow }>(`/workflows/${selectedId}`, {
            method: "PATCH",
            body,
          });
      const saved = data.workflow;
      setWorkflows((list) =>
        isNew
          ? [...list, saved]
          : list.map((item) => (item.id === saved.id ? saved : item)),
      );
      setSelectedId(saved.id);
      setDraft(toDraft(saved));
      setCreating(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!selectedId || !window.confirm("Delete this workflow and its runs?")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/workflows/${selectedId}`, { method: "DELETE" });
      const remaining = workflows.filter((item) => item.id !== selectedId);
      setWorkflows(remaining);
      setRuns((list) => list.filter((run) => run.workflowId !== selectedId));
      setSelectedId(remaining[0]?.id ?? null);
      setDraft(toDraft(remaining[0]));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    if (!selectedId || busy) return;
    setBusy(true);
    setError(null);
    try {
      let payload: Record<string, unknown> = {};
      if (runPayload.trim()) {
        const parsed = parseJson(runPayload, "Run payload");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          payload = parsed as Record<string, unknown>;
        } else {
          throw new Error("Run payload must be a JSON object");
        }
      }
      const data = await api<{ run: WorkflowRun }>(
        `/workflows/${selectedId}/run`,
        { method: "POST", body: JSON.stringify({ payload }) },
      );
      setRuns((list) => [data.run, ...list]);
      setExpandedRun(data.run.id);
      if (data.run.status === "failed") {
        setError(data.run.error ?? "The workflow failed - see the run log.");
      }
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Run failed");
    } finally {
      setBusy(false);
    }
  };

  const setConfig = (index: number, key: string, value: string) => {
    setDraft((current) => ({
      ...current,
      actions: current.actions.map((action, position) =>
        position === index
          ? { ...action, config: { ...action.config, [key]: value } }
          : action,
      ),
    }));
  };

  const appendVariable = (index: number, key: string, variable: string) => {
    const current = draft.actions[index]?.config[key] ?? "";
    setConfig(index, key, `${current}{{${variable}}}`);
  };

  const selectedRuns = selectedId
    ? runs.filter((run) => run.workflowId === selectedId)
    : runs;

  return (
    <div className="db-studio wf-studio">
      <header className="db-header">
        <Link className="db-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <span className="db-crumb">
          Automation Studio · {projectName}
        </span>
        <nav className="db-nav">
          <Link href={`/studio/design?project=${projectId}`}>Design Studio</Link>
          <Link href={`/studio/database/${projectId}`}>Database Studio</Link>
          <Link href={`/studio/backend/${projectId}`}>Backend Studio</Link>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
      </header>

      <div className="db-body">
        <aside className="db-side">
          <div className="db-side-head">
            <span>Workflows</span>
            <button
              type="button"
              className="db-icon-btn"
              title="New workflow"
              onClick={startCreate}
            >
              +
            </button>
          </div>
          <ul className="db-table-list">
            {workflows.map((workflow) => (
              <li key={workflow.id}>
                <button
                  type="button"
                  className={`db-table-item wf-list-item${workflow.id === selectedId ? " db-table-item-active" : ""}${workflow.enabled ? "" : " wf-list-item-off"}`}
                  onClick={() => select(workflow)}
                >
                  <span className="wf-list-name">
                    <i
                      className={`wf-list-dot${workflow.enabled ? " wf-list-dot-on" : ""}`}
                      aria-hidden="true"
                    />
                    {workflow.name}
                  </span>
                  <em>{workflow.trigger.type}</em>
                </button>
              </li>
            ))}
          </ul>
          {!workflows.length && (
            <p className="db-empty">
              No workflow yet. Create one to automate your app.
            </p>
          )}
        </aside>

        <section className="db-main">
          {error && (
            <p className="db-error" role="alert">
              {error}
              <button
                type="button"
                className="db-icon-btn"
                onClick={() => setError(null)}
              >
                ✕
              </button>
            </p>
          )}

          <div className="wf-stats">
            <div>
              <strong>{workflows.length}</strong>
              <span>Workflows</span>
            </div>
            <div>
              <strong>{workflows.filter((workflow) => workflow.enabled).length}</strong>
              <span>Active</span>
            </div>
            <div>
              <strong>{runs.filter((run) => run.status === "failed").length}</strong>
              <span>Failed runs</span>
            </div>
            <div>
              <strong>{runs.length}</strong>
              <span>Recent runs</span>
            </div>
          </div>

          <div className="db-main-head">
            <div className="wf-main-title">
              <h1>{creating ? "New workflow" : draft.name}</h1>
              <p>
                {draft.trigger.type} trigger · {draft.conditions.length}{" "}
                condition(s) · {draft.actions.length} action(s)
              </p>
            </div>
            {!creating && selectedId && (
              <button
                type="button"
                className="db-btn db-btn-danger"
                onClick={() => void remove()}
                disabled={busy}
              >
                Delete
              </button>
            )}
          </div>

          {!creating && selectedId && (
            <>
              <div className="wf-mode-toggle" role="tablist" aria-label="Automation editor mode">
                <button
                  type="button"
                  className={mode === "visual" ? "db-tab db-tab-active" : "db-tab"}
                  onClick={() => setMode("visual")}
                >
                  Visual builder
                </button>
                <button
                  type="button"
                  className={mode === "advanced" ? "db-tab db-tab-active" : "db-tab"}
                  onClick={() => setMode("advanced")}
                >
                  Advanced editor
                </button>
              </div>
              {mode === "visual" && (
                <WorkflowCanvas
                  workflowId={selectedId}
                  trigger={draft.trigger}
                  conditions={draft.conditions}
                  actions={draft.actions as unknown as Workflow["actions"]}
                  lastRun={lastRun ?? null}
                  selectedActionId={selectedActionId}
                  onChangeActions={(next) =>
                    setDraft((current) => ({
                      ...current,
                      actions: next.map((action) => ({
                        id: action.id,
                        type: action.type,
                        retries: action.retries ?? 0,
                        config: action.config as Record<string, string>,
                      })),
                    }))
                  }
                  onSelectAction={(id) => {
                    if (id) focusAction(id);
                    else setSelectedActionId(null);
                  }}
                  onAddAction={() =>
                    setDraft((current) => ({
                      ...current,
                      actions: [
                        ...current.actions,
                        { id: actionId(), type: "log", retries: 0, config: {} },
                      ],
                    }))
                  }
                />
              )}
            </>
          )}

          <div className="wf-form">
            <div className="wf-row">
              <label className="db-field">
                <span>Name</span>
                <input
                  className="db-input"
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </label>
              <label className="db-check">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      enabled: event.target.checked,
                    }))
                  }
                />
                Enabled
              </label>
            </div>

            <p className="db-section-label">Trigger</p>
            <div className="wf-row">
              <select
                className="db-input"
                value={draft.trigger.type}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    trigger: {
                      type: event.target.value as WorkflowTrigger["type"],
                    },
                  }))
                }
              >
                <option value="manual">Manual</option>
                <option value="event">On a data event</option>
                <option value="schedule">On a schedule</option>
              </select>
              {draft.trigger.type === "event" && (
                <>
                  <select
                    className="db-input"
                    value={draft.trigger.tableId ?? ""}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        trigger: {
                          ...current.trigger,
                          tableId: event.target.value,
                        },
                      }))
                    }
                  >
                    <option value="">table…</option>
                    {tables.map((table) => (
                      <option key={table.id} value={table.id}>
                        {table.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="db-input"
                    value={draft.trigger.event ?? "created"}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        trigger: {
                          ...current.trigger,
                          event: event.target.value as "created" | "updated" | "deleted",
                        },
                      }))
                    }
                  >
                    <option value="created">created</option>
                    <option value="updated">updated</option>
                    <option value="deleted">deleted</option>
                  </select>
                </>
              )}
              {draft.trigger.type === "schedule" && (
                <label className="db-field">
                  <span>Every (minutes)</span>
                  <input
                    className="db-input"
                    type="number"
                    min={1}
                    max={10080}
                    value={draft.trigger.everyMinutes ?? 60}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        trigger: {
                          ...current.trigger,
                          everyMinutes: Number(event.target.value),
                        },
                      }))
                    }
                  />
                </label>
              )}
            </div>
            {draft.trigger.type === "schedule" && (
              <p className="db-erd-hint">
                Executed by the external scheduler: POST /api/cron/automations
                with the CRON_SECRET bearer token.
              </p>
            )}

            <p className="db-section-label">
              Conditions (all must match)
            </p>
            {draft.conditions.map((condition, index) => (
              <div className="wf-row" key={index}>
                <input
                  className="db-input"
                  placeholder="record.status"
                  value={condition.field}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      conditions: current.conditions.map((item, position) =>
                        position === index
                          ? { ...item, field: event.target.value }
                          : item,
                      ),
                    }))
                  }
                />
                <select
                  className="db-input"
                  value={condition.operator}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      conditions: current.conditions.map((item, position) =>
                        position === index
                          ? {
                              ...item,
                              operator: event.target.value as ConditionOperator,
                            }
                          : item,
                      ),
                    }))
                  }
                >
                  {OPERATORS.map((operator) => (
                    <option key={operator} value={operator}>
                      {operator}
                    </option>
                  ))}
                </select>
                <input
                  className="db-input"
                  placeholder="value"
                  value={condition.value ?? ""}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      conditions: current.conditions.map((item, position) =>
                        position === index
                          ? { ...item, value: event.target.value }
                          : item,
                      ),
                    }))
                  }
                />
                <button
                  type="button"
                  className="db-icon-btn"
                  title="Remove condition"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      conditions: current.conditions.filter(
                        (_, position) => position !== index,
                      ),
                    }))
                  }
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="db-btn"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  conditions: [
                    ...current.conditions,
                    { field: "record.status", operator: "equals", value: "" },
                  ],
                }))
              }
            >
              + Add condition
            </button>

            <p className="db-section-label">Actions (run in order)</p>
            {draft.actions.map((action, index) => (
              <div
                className={`wf-action${collapsed[action.id] ? " wf-action-collapsed" : ""}`}
                key={action.id}
                id={`wf-action-${action.id}`}
              >
                <div className="wf-row">
                  <span className="wf-action-icon" aria-hidden="true">
                    {ACTION_ICONS[action.type]}
                  </span>
                  <span className="db-count">#{index + 1}</span>
                  <select
                    className="db-input"
                    value={action.type}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        actions: current.actions.map((item, position) =>
                          position === index
                            ? {
                                ...item,
                                type: event.target.value as ActionType,
                                config: {},
                              }
                            : item,
                        ),
                      }))
                    }
                  >
                    {Object.entries(ACTION_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <label className="db-check" title="Extra attempts on failure">
                    retries
                    <input
                      className="db-input wf-retries"
                      type="number"
                      min={0}
                      max={3}
                      value={action.retries}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          actions: current.actions.map((item, position) =>
                            position === index
                              ? { ...item, retries: Number(event.target.value) }
                              : item,
                          ),
                        }))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="db-icon-btn"
                    title={collapsed[action.id] ? "Expand" : "Collapse"}
                    onClick={() =>
                      setCollapsed((current) => ({
                        ...current,
                        [action.id]: !current[action.id],
                      }))
                    }
                  >
                    {collapsed[action.id] ? "▸" : "▾"}
                  </button>
                  <button
                    type="button"
                    className="db-icon-btn"
                    title="Remove action"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        actions: current.actions.filter(
                          (_, position) => position !== index,
                        ),
                      }))
                    }
                  >
                    ✕
                  </button>
                </div>

                {["create_record", "update_record", "delete_record"].includes(
                  action.type,
                ) && (
                  <div className="wf-row">
                    <select
                      className="db-input"
                      value={action.config.tableId ?? ""}
                      onChange={(event) =>
                        setConfig(index, "tableId", event.target.value)
                      }
                    >
                      <option value="">table…</option>
                      {tables.map((table) => (
                        <option key={table.id} value={table.id}>
                          {table.name}
                        </option>
                      ))}
                    </select>
                    {(action.type === "update_record" ||
                      action.type === "delete_record") && (
                      <input
                        className="db-input"
                        placeholder="recordId or {{recordId}}"
                        value={action.config.recordId ?? ""}
                        onChange={(event) =>
                          setConfig(index, "recordId", event.target.value)
                        }
                      />
                    )}
                  </div>
                )}
                {(action.type === "create_record" ||
                  action.type === "update_record") && (
                  <textarea
                    className="db-input bk-body-input"
                    rows={4}
                    spellCheck={false}
                    placeholder='{ "name": "{{record.name}}" }'
                    value={action.config.data ?? ""}
                    onChange={(event) => setConfig(index, "data", event.target.value)}
                  />
                )}
                {action.type === "run_function" && (
                  <div className="wf-row">
                    <select
                      className="db-input"
                      value={action.config.functionId ?? ""}
                      onChange={(event) =>
                        setConfig(index, "functionId", event.target.value)
                      }
                    >
                      <option value="">function…</option>
                      {functions.map((fn) => (
                        <option key={fn.id} value={fn.id}>
                          {fn.name}
                        </option>
                      ))}
                    </select>
                    <textarea
                      className="db-input bk-body-input"
                      rows={3}
                      spellCheck={false}
                      placeholder='{ "key": "{{record.name}}" }'
                      value={action.config.params ?? ""}
                      onChange={(event) =>
                        setConfig(index, "params", event.target.value)
                      }
                    />
                  </div>
                )}
                {action.type === "send_http" && (
                  <>
                    <div className="wf-row">
                      <select
                        className="db-input wf-method"
                        value={action.config.method ?? "GET"}
                        onChange={(event) =>
                          setConfig(index, "method", event.target.value)
                        }
                      >
                        {["GET", "POST", "PUT", "PATCH", "DELETE"].map((method) => (
                          <option key={method} value={method}>
                            {method}
                          </option>
                        ))}
                      </select>
                      <input
                        className="db-input"
                        placeholder="https://api.example.com/hook"
                        value={action.config.url ?? ""}
                        onChange={(event) => setConfig(index, "url", event.target.value)}
                      />
                    </div>
                    <textarea
                      className="db-input bk-body-input"
                      rows={2}
                      spellCheck={false}
                      placeholder='{ "authorization": "Bearer …" }'
                      value={action.config.headers ?? ""}
                      onChange={(event) =>
                        setConfig(index, "headers", event.target.value)
                      }
                    />
                    <textarea
                      className="db-input bk-body-input"
                      rows={3}
                      spellCheck={false}
                      placeholder='{ "event": "{{trigger.event}}" }'
                      value={action.config.body ?? ""}
                      onChange={(event) => setConfig(index, "body", event.target.value)}
                    />
                  </>
                )}
                {action.type === "send_email" && (
                  <>
                    <div className="wf-row">
                      <input
                        className="db-input"
                        placeholder="to - {{record.email}}"
                        value={action.config.to ?? ""}
                        onChange={(event) => setConfig(index, "to", event.target.value)}
                      />
                      <VariableMenu
                        variables={variables}
                        onPick={(variable) => appendVariable(index, "to", variable)}
                      />
                    </div>
                    <div className="wf-row">
                      <input
                        className="db-input"
                        placeholder="Subject - Confirmation for {{record.name}}"
                        value={action.config.subject ?? ""}
                        onChange={(event) =>
                          setConfig(index, "subject", event.target.value)
                        }
                      />
                      <VariableMenu
                        variables={variables}
                        onPick={(variable) =>
                          appendVariable(index, "subject", variable)
                        }
                      />
                    </div>
                    <textarea
                      className="db-input bk-body-input"
                      rows={4}
                      spellCheck={false}
                      placeholder="<h1>Merci {{record.name}}</h1>"
                      value={action.config.html ?? ""}
                      onChange={(event) => setConfig(index, "html", event.target.value)}
                    />
                    <div className="wf-row">
                      <textarea
                        className="db-input bk-body-input"
                        rows={2}
                        spellCheck={false}
                        placeholder="Plain text fallback"
                        value={action.config.text ?? ""}
                        onChange={(event) =>
                          setConfig(index, "text", event.target.value)
                        }
                      />
                      <VariableMenu
                        variables={variables}
                        onPick={(variable) =>
                          appendVariable(index, "html", variable)
                        }
                      />
                    </div>
                  </>
                )}
                {action.type === "log" && (
                  <div className="wf-row">
                    <input
                      className="db-input"
                      placeholder="Message (supports {{record.name}})"
                      value={action.config.message ?? ""}
                      onChange={(event) =>
                        setConfig(index, "message", event.target.value)
                      }
                    />
                    <VariableMenu
                      variables={variables}
                      onPick={(variable) =>
                        appendVariable(index, "message", variable)
                      }
                    />
                  </div>
                )}
              </div>
            ))}
            <button
              type="button"
              className="db-btn"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  actions: [
                    ...current.actions,
                    { id: actionId(), type: "log", retries: 0, config: {} },
                  ],
                }))
              }
            >
              + Add action
            </button>

            <div className="wf-save">
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={() => void save()}
                disabled={busy}
              >
                {busy ? "Working…" : creating || !selectedId ? "Create workflow" : "Save"}
              </button>
              {!creating && selectedId && (
                <button
                  type="button"
                  className="db-btn"
                  onClick={() => void runNow()}
                  disabled={busy}
                >
                  ▶ Run now
                </button>
              )}
              {creating && (
                <button
                  type="button"
                  className="db-btn"
                  onClick={() => {
                    setCreating(false);
                    setDraft(toDraft(workflows[0]));
                    setSelectedId(workflows[0]?.id ?? null);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
            {!creating && selectedId && (
              <label className="db-field">
                <span>Run payload (JSON, used by conditions and templates)</span>
                <textarea
                  className="db-input bk-body-input"
                  rows={4}
                  spellCheck={false}
                  value={runPayload}
                  onChange={(event) => setRunPayload(event.target.value)}
                />
              </label>
            )}
          </div>

          <div className="wf-runs">
            <div className="wf-runs-head">
              <p className="db-section-label">
                Runs {selectedId ? "(this workflow)" : "(all workflows)"}
              </p>
              <span className="db-count">{selectedRuns.length}</span>
            </div>
            {selectedRuns.length ? (
              <ul className="wf-run-list">
                {selectedRuns.slice(0, 20).map((run) => (
                  <li key={run.id} className={`wf-run wf-run-${run.status}`}>
                    <button
                      type="button"
                      className="wf-run-head"
                      onClick={() =>
                        setExpandedRun((current) =>
                          current === run.id ? null : run.id,
                        )
                      }
                    >
                      <span className={`db-flag wf-status-${run.status}`}>
                        {run.status}
                      </span>
                      <code>{run.id}</code>
                      <span>{new Date(run.startedAt).toLocaleString()}</span>
                      <span>{run.attempts} attempt(s)</span>
                      {run.error && <em>{run.error}</em>}
                    </button>
                    {expandedRun === run.id && (
                      <div className="wf-run-body">
                        <p className="db-erd-hint">
                          Trigger:{" "}
                          <code>{JSON.stringify(run.trigger).slice(0, 200)}</code>
                        </p>
                        <table className="db-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Action</th>
                              <th>Status</th>
                              <th>Attempt</th>
                              <th>Duration</th>
                              <th>Message</th>
                            </tr>
                          </thead>
                          <tbody>
                            {run.logs.map((log, index) => {
                              const isRetry =
                                log.status === "failed" &&
                                run.logs
                                  .slice(index + 1)
                                  .some((later) => later.action === log.action);
                              const label = isRetry ? "retry" : log.status;
                              return (
                                <tr
                                  key={index}
                                  className={`wf-log-row wf-log-row-${log.status}`}
                                >
                                  <td>{log.step}</td>
                                  <td>{log.action}</td>
                                  <td>
                                    <span className={`wf-log-pill wf-log-${label}`}>
                                      {label}
                                    </span>
                                  </td>
                                  <td>{log.attempt || "—"}</td>
                                  <td>{log.durationMs} ms</td>
                                  <td>{log.message}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="db-empty">
                No run yet. Use « Run now » or trigger a data event.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
