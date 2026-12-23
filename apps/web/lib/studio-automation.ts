import { getDb } from "./db";
import { sendTransactionalEmail } from "./email";
import { getServerEnv } from "./env-vars";
import { runFunctionInSandbox } from "./function-sandbox";
import { canWriteProject, getProject, getProjectById } from "./projects";
import {
  createRecord,
  deleteRecord,
  StudioError,
  updateRecord,
} from "./studio-database";
import { getFunction } from "./studio-functions";

/**
 * Automation Studio : workflows déclenchés manuellement, par un événement du
 * runtime ou par un planificateur externe. Chaque exécution est journalisée
 * (actions, tentatives, erreurs) dans automation_runs.
 */

export type TriggerType = "manual" | "event" | "schedule";
export type EventKind = "created" | "updated" | "deleted";

export type WorkflowTrigger = {
  type: TriggerType;
  /** Pour event : table qui déclenche. */
  tableId?: string;
  event?: EventKind;
  /** Pour schedule : intervalle minimal entre deux exécutions. */
  everyMinutes?: number;
};

export type ConditionOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "gt"
  | "lt"
  | "exists";

export type WorkflowCondition = {
  field: string;
  operator: ConditionOperator;
  value?: string;
};

export type ActionType =
  | "create_record"
  | "update_record"
  | "delete_record"
  | "run_function"
  | "send_http"
  | "send_email"
  | "log";

export type WorkflowAction = {
  id: string;
  type: ActionType;
  config: Record<string, unknown>;
  /** Tentatives supplémentaires en cas d'échec (0-3). */
  retries?: number;
};

export type Workflow = {
  id: string;
  projectId: string;
  name: string;
  enabled: boolean;
  trigger: WorkflowTrigger;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  createdAt: string;
  updatedAt: string;
};

export type RunLogEntry = {
  step: number;
  action: string;
  status: "success" | "failed" | "skipped";
  attempt: number;
  durationMs: number;
  message: string;
};

export type RunStatus = "success" | "failed" | "skipped" | "running";

export type WorkflowRun = {
  id: string;
  workflowId: string;
  status: RunStatus;
  trigger: unknown;
  logs: RunLogEntry[];
  error?: string;
  attempts: number;
  startedAt: string;
  finishedAt?: string;
};

type WorkflowRow = {
  id: string;
  project_id: string;
  name: string;
  enabled: number;
  trigger_type: TriggerType;
  trigger_config: string;
  conditions: string;
  actions: string;
  created_at: string;
  updated_at: string;
};

type RunRow = {
  id: string;
  project_id: string;
  workflow_id: string;
  status: RunStatus;
  trigger: string;
  logs: string;
  error: string | null;
  attempts: number;
  started_at: string;
  finished_at: string | null;
};

const ACTION_TYPES: ActionType[] = [
  "create_record",
  "update_record",
  "delete_record",
  "run_function",
  "send_http",
  "send_email",
  "log",
];
const OPERATORS: ConditionOperator[] = [
  "equals",
  "not_equals",
  "contains",
  "gt",
  "lt",
  "exists",
];
const EVENTS: EventKind[] = ["created", "updated", "deleted"];
/** Délai de base entre deux tentatives (multiplié par le numéro d'essai). */
const RETRY_DELAY_MS = Number(process.env.AUTOMATION_RETRY_DELAY_MS ?? 100);
/** Garde anti-boucle : un workflow déjà en cours sur ce processus est ignoré. */
const runningWorkflows = new Set<string>();

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function rowToWorkflow(row: WorkflowRow): Workflow {
  const trigger = JSON.parse(row.trigger_config) as Omit<WorkflowTrigger, "type">;
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    enabled: Boolean(row.enabled),
    trigger: { type: row.trigger_type, ...trigger },
    conditions: JSON.parse(row.conditions) as WorkflowCondition[],
    actions: JSON.parse(row.actions) as WorkflowAction[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToRun(row: RunRow): WorkflowRun {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    status: row.status,
    trigger: JSON.parse(row.trigger) as unknown,
    logs: JSON.parse(row.logs) as RunLogEntry[],
    error: row.error ?? undefined,
    attempts: Number(row.attempts),
    startedAt: row.started_at,
    finishedAt: row.finished_at ?? undefined,
  };
}

// ---------- Templates & conditions ----------

function resolvePath(source: unknown, path: string): unknown {
  return path
    .split(".")
    .filter(Boolean)
    .reduce<unknown>((current, key) => {
      if (current === null || current === undefined) return undefined;
      if (Array.isArray(current)) return current[Number(key)];
      if (typeof current === "object") {
        return (current as Record<string, unknown>)[key];
      }
      return undefined;
    }, source);
}

/** Remplace {{chemin}} par la valeur correspondante (valeur brute si seul). */
export function interpolate(template: unknown, context: unknown): unknown {
  if (typeof template === "string") {
    const exact = template.match(/^\{\{([^}]+)\}\}$/);
    if (exact) return resolvePath(context, exact[1].trim());
    return template.replace(/\{\{([^}]+)\}\}/g, (_match, pathValue: string) => {
      const value = resolvePath(context, pathValue.trim());
      if (value === undefined || value === null) return "";
      return typeof value === "object" ? JSON.stringify(value) : String(value);
    });
  }
  if (Array.isArray(template)) {
    return template.map((item) => interpolate(item, context));
  }
  if (template && typeof template === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(template)) {
      result[key] = interpolate(value, context);
    }
    return result;
  }
  return template;
}

/** Contexte exposé aux conditions et aux templates : record = données, recordId… */
export function workflowContext(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const record = payload.record as
    | { id?: string; data?: Record<string, unknown> }
    | undefined;
  return {
    ...payload,
    // Raccourcis pratiques dans l'éditeur : record.status, recordId…
    record: record?.data ?? {},
    recordId: record?.id,
    raw: payload,
  };
}

export function evaluateConditions(
  conditions: WorkflowCondition[],
  payload: Record<string, unknown>,
): { passed: boolean; failed?: WorkflowCondition } {
  const context = workflowContext(payload);
  for (const condition of conditions) {
    const value = resolvePath(context, condition.field);
    const expected = condition.value;
    let passed = false;
    switch (condition.operator) {
      case "exists":
        passed = value !== undefined && value !== null && value !== "";
        break;
      case "equals":
        passed = String(value ?? "") === String(expected ?? "");
        break;
      case "not_equals":
        passed = String(value ?? "") !== String(expected ?? "");
        break;
      case "contains":
        passed = String(value ?? "").includes(String(expected ?? ""));
        break;
      case "gt":
        passed = Number(value) > Number(expected);
        break;
      case "lt":
        passed = Number(value) < Number(expected);
        break;
      default:
        passed = false;
    }
    if (!passed) return { passed: false, failed: condition };
  }
  return { passed: true };
}

// ---------- Validation ----------

async function validateWorkflowInput(
  projectId: string,
  input: {
    name?: string;
    trigger?: WorkflowTrigger;
    conditions?: WorkflowCondition[];
    actions?: WorkflowAction[];
  },
): Promise<void> {
  if (input.name !== undefined && !input.name.trim()) {
    throw new StudioError("Workflow name is required", "invalid");
  }
  if (input.trigger) {
    const trigger = input.trigger;
    if (!["manual", "event", "schedule"].includes(trigger.type)) {
      throw new StudioError("Invalid trigger type", "invalid");
    }
    if (trigger.type === "event") {
      if (!trigger.tableId) {
        throw new StudioError("Event trigger needs a table", "invalid");
      }
      if (trigger.event && !EVENTS.includes(trigger.event)) {
        throw new StudioError("Invalid event", "invalid");
      }
    }
    if (trigger.type === "schedule") {
      const minutes = Number(trigger.everyMinutes);
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 10_080) {
        throw new StudioError(
          "Schedule needs everyMinutes between 1 and 10080",
          "invalid",
        );
      }
    }
  }
  if (input.conditions) {
    if (input.conditions.length > 10) {
      throw new StudioError("At most 10 conditions", "invalid");
    }
    for (const condition of input.conditions) {
      if (!condition.field?.trim()) {
        throw new StudioError("Condition field is required", "invalid");
      }
      if (!OPERATORS.includes(condition.operator)) {
        throw new StudioError("Invalid condition operator", "invalid");
      }
    }
  }
  if (input.actions) {
    if (input.actions.length < 1 || input.actions.length > 10) {
      throw new StudioError("A workflow needs 1 to 10 actions", "invalid");
    }
    const db = await getDb();
    for (const action of input.actions) {
      if (!ACTION_TYPES.includes(action.type)) {
        throw new StudioError("Invalid action type", "invalid");
      }
      const retries = Number(action.retries ?? 0);
      if (!Number.isInteger(retries) || retries < 0 || retries > 3) {
        throw new StudioError("Retries must be 0-3", "invalid");
      }
      const config = action.config ?? {};
      if (["create_record", "update_record", "delete_record"].includes(action.type)) {
        const table = await db.get(
          "SELECT id FROM studio_tables WHERE id = ? AND project_id = ?",
          [String(config.tableId ?? ""), projectId],
        );
        if (!table) {
          throw new StudioError("Action targets an unknown table", "invalid");
        }
        if (
          (action.type === "update_record" || action.type === "delete_record") &&
          !String(config.recordId ?? "").trim()
        ) {
          throw new StudioError("Action needs a recordId", "invalid");
        }
      }
      if (action.type === "run_function") {
        const fn = await db.get(
          "SELECT id FROM backend_functions WHERE id = ? AND project_id = ?",
          [String(config.functionId ?? ""), projectId],
        );
        if (!fn) throw new StudioError("Action targets an unknown function", "invalid");
      }
      if (action.type === "send_http") {
        const url = String(config.url ?? "").trim();
        if (!url) throw new StudioError("HTTP action needs a URL", "invalid");
        assertSafeHttpUrl(url);
      }
      if (action.type === "send_email") {
        const to = String(config.to ?? "").trim();
        const subject = String(config.subject ?? "").trim();
        if (!to) throw new StudioError("Email action needs a recipient", "invalid");
        if (!subject) throw new StudioError("Email action needs a subject", "invalid");
        const hasTemplate = to.includes("{{");
        if (!hasTemplate && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
          throw new StudioError("Email recipient is invalid", "invalid");
        }
      }
      if (action.type === "log" && !String(config.message ?? "").trim()) {
        throw new StudioError("Log action needs a message", "invalid");
      }
    }
  }
}

/**
 * Garde SSRF : refuse les schémas non HTTP(S) et les hôtes internes.
 * (Ne couvre pas le DNS rebinding - à compléter par un réseau sortant filtré.)
 */
export function assertSafeHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new StudioError("Invalid URL", "invalid");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new StudioError("Only http(s) URLs are allowed", "invalid");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const blockedNames = [
    "localhost",
    "0.0.0.0",
    "::1",
    "metadata.google.internal",
  ];
  if (
    blockedNames.includes(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new StudioError("This host is not allowed", "invalid");
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    const blocked =
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168);
    if (blocked) throw new StudioError("This host is not allowed", "invalid");
  }
  if (/^(fc|fd|fe80)/i.test(host)) {
    throw new StudioError("This host is not allowed", "invalid");
  }
  return url;
}

// ---------- CRUD (Studio, propriétaire du projet) ----------

async function requireWrite(owner: string, projectId: string): Promise<void> {
  const project = await getProject(owner, projectId);
  if (!project) throw new StudioError("Project not found", "not_found");
  if (!(await canWriteProject(owner, project))) {
    throw new StudioError(
      "You do not have edit rights on this project",
      "forbidden",
    );
  }
}

const DEFAULT_ACTIONS: WorkflowAction[] = [
  {
    id: "act_log",
    type: "log",
    config: { message: "Workflow ran for {{recordId}}" },
  },
];

export async function listWorkflows(
  owner: string,
  projectId: string,
): Promise<Workflow[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<WorkflowRow>(
    "SELECT * FROM automation_workflows WHERE project_id = ? ORDER BY created_at ASC",
    [projectId],
  );
  return rows.map(rowToWorkflow);
}

export async function createWorkflow(
  owner: string,
  projectId: string,
  input: {
    name: string;
    trigger?: WorkflowTrigger;
    conditions?: WorkflowCondition[];
    actions?: WorkflowAction[];
  },
): Promise<Workflow> {
  await requireWrite(owner, projectId);
  await validateWorkflowInput(projectId, input);
  const now = new Date().toISOString();
  const id = newId("wf");
  const trigger = input.trigger ?? { type: "manual" };
  const { type, ...triggerConfig } = trigger;
  const db = await getDb();
  await db.run(
    `INSERT INTO automation_workflows (id, project_id, name, enabled, trigger_type, trigger_config, conditions, actions, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      input.name.trim().slice(0, 80),
      type,
      JSON.stringify(triggerConfig),
      JSON.stringify(input.conditions ?? []),
      JSON.stringify(input.actions ?? DEFAULT_ACTIONS),
      now,
      now,
    ],
  );
  const row = await db.get<WorkflowRow>(
    "SELECT * FROM automation_workflows WHERE id = ?",
    [id],
  );
  if (!row) throw new StudioError("Workflow not found", "not_found");
  return rowToWorkflow(row);
}

export async function updateWorkflow(
  owner: string,
  projectId: string,
  workflowId: string,
  patch: {
    name?: string;
    enabled?: boolean;
    trigger?: WorkflowTrigger;
    conditions?: WorkflowCondition[];
    actions?: WorkflowAction[];
  },
): Promise<Workflow> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const row = await db.get<WorkflowRow>(
    "SELECT * FROM automation_workflows WHERE id = ? AND project_id = ?",
    [workflowId, projectId],
  );
  if (!row) throw new StudioError("Workflow not found", "not_found");
  await validateWorkflowInput(projectId, patch);
  const current = rowToWorkflow(row);
  const trigger = patch.trigger ?? current.trigger;
  const { type, ...triggerConfig } = trigger;
  await db.run(
    `UPDATE automation_workflows SET name = ?, enabled = ?, trigger_type = ?, trigger_config = ?, conditions = ?, actions = ?, updated_at = ? WHERE id = ?`,
    [
      patch.name?.trim().slice(0, 80) ?? current.name,
      patch.enabled === undefined ? (current.enabled ? 1 : 0) : patch.enabled ? 1 : 0,
      type,
      JSON.stringify(triggerConfig),
      JSON.stringify(patch.conditions ?? current.conditions),
      JSON.stringify(patch.actions ?? current.actions),
      new Date().toISOString(),
      workflowId,
    ],
  );
  const updated = await db.get<WorkflowRow>(
    "SELECT * FROM automation_workflows WHERE id = ?",
    [workflowId],
  );
  if (!updated) throw new StudioError("Workflow not found", "not_found");
  return rowToWorkflow(updated);
}

export async function deleteWorkflow(
  owner: string,
  projectId: string,
  workflowId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  await db.run("DELETE FROM automation_runs WHERE workflow_id = ?", [workflowId]);
  const result = await db.run(
    "DELETE FROM automation_workflows WHERE id = ? AND project_id = ?",
    [workflowId, projectId],
  );
  return result.changes > 0;
}

export async function listRuns(
  owner: string,
  projectId: string,
  workflowId?: string,
  limit = 20,
): Promise<WorkflowRun[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = workflowId
    ? await db.all<RunRow>(
        "SELECT * FROM automation_runs WHERE project_id = ? AND workflow_id = ? ORDER BY started_at DESC LIMIT ?",
        [projectId, workflowId, limit],
      )
    : await db.all<RunRow>(
        "SELECT * FROM automation_runs WHERE project_id = ? ORDER BY started_at DESC LIMIT ?",
        [projectId, limit],
      );
  return rows.map(rowToRun);
}

// ---------- Exécution ----------

type ActionContext = {
  projectId: string;
  owner: string;
  payload: Record<string, unknown>;
  runId: string;
};

async function executeAction(
  action: WorkflowAction,
  context: ActionContext,
): Promise<string> {
  const config = interpolate(action.config ?? {}, {
    ...workflowContext(context.payload),
    trigger: context.payload,
    run: { id: context.runId },
  }) as Record<string, unknown>;

  switch (action.type) {
    case "log": {
      return `Logged: ${String(config.message ?? "")}`;
    }
    case "create_record": {
      const record = await createRecord(
        context.owner,
        context.projectId,
        String(config.tableId),
        (config.data ?? {}) as Record<string, unknown>,
      );
      return `Created record ${record.id}`;
    }
    case "update_record": {
      const record = await updateRecord(
        context.owner,
        context.projectId,
        String(config.tableId),
        String(config.recordId),
        (config.data ?? {}) as Record<string, unknown>,
      );
      return `Updated record ${record.id}`;
    }
    case "delete_record": {
      const deleted = await deleteRecord(
        context.owner,
        context.projectId,
        String(config.tableId),
        String(config.recordId),
      );
      if (!deleted) throw new Error("Record not found");
      return `Deleted record ${String(config.recordId)}`;
    }
    case "run_function": {
      const fn = await getFunction(
        context.owner,
        context.projectId,
        String(config.functionId),
      );
      const env = await getServerEnv(
        context.projectId,
        process.env.NODE_ENV === "production" ? "production" : "development",
      );
      const result = await runFunctionInSandbox(
        fn.code,
        {
          trigger: context.payload,
          params: (config.params ?? {}) as Record<string, unknown>,
          env,
        },
        { timeoutMs: fn.timeoutMs },
      );
      if (!result.ok) throw new Error(result.error ?? "Function failed");
      return `Function ${fn.name} returned ${JSON.stringify(result.body).slice(0, 300)}`;
    }
    case "send_http": {
      const url = assertSafeHttpUrl(String(config.url ?? ""));
      const method = String(config.method ?? "GET").toUpperCase();
      const headers = (config.headers ?? {}) as Record<string, string>;
      const body =
        config.body === undefined || method === "GET" || method === "HEAD"
          ? undefined
          : typeof config.body === "string"
            ? config.body
            : JSON.stringify(config.body);
      const response = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(10_000),
      });
      const text = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${text.slice(0, 300)}`);
      }
      return `HTTP ${response.status} (${text.length} bytes)`;
    }
    case "send_email": {
      const to = String(config.to ?? "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        throw new Error(`Invalid recipient email "${to}"`);
      }
      const subject = String(config.subject ?? "").trim();
      if (!subject) throw new Error("Email subject is empty");
      const text = String(config.text ?? "").trim();
      const html = String(config.html ?? "").trim();
      if (!html && !text) throw new Error("Email needs HTML or text content");
      const sent = await sendTransactionalEmail({
        to,
        subject,
        html: html || `<pre style="font-family: inherit">${escapeHtml(text)}</pre>`,
        text: text || undefined,
      });
      if (!sent) {
        throw new Error(
          "Email was not sent (AUTH_RESEND_KEY missing or provider refused)",
        );
      }
      return `Email sent to ${to} - "${subject}"`;
    }
    default:
      throw new Error(`Unsupported action ${action.type}`);
  }
}

async function saveRun(run: WorkflowRun, projectId: string): Promise<void> {
  const db = await getDb();
  await db.run(
    `INSERT INTO automation_runs (id, project_id, workflow_id, status, trigger, logs, error, attempts, started_at, finished_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      run.id,
      projectId,
      run.workflowId,
      run.status,
      JSON.stringify(run.trigger ?? {}),
      JSON.stringify(run.logs),
      run.error ?? null,
      run.attempts,
      run.startedAt,
      run.finishedAt ?? null,
    ],
  );
}

/** Exécute un workflow et journalise le run (usage interne/runtime). */
export async function executeWorkflow(
  projectId: string,
  workflow: Workflow,
  payload: Record<string, unknown>,
): Promise<WorkflowRun> {
  const run: WorkflowRun = {
    id: newId("run"),
    workflowId: workflow.id,
    status: "running",
    trigger: payload,
    logs: [],
    attempts: 0,
    startedAt: new Date().toISOString(),
  };

  if (runningWorkflows.has(workflow.id)) {
    run.status = "skipped";
    run.logs.push({
      step: 0,
      action: "guard",
      status: "skipped",
      attempt: 0,
      durationMs: 0,
      message: "Workflow already running (loop protection)",
    });
    run.finishedAt = new Date().toISOString();
    await saveRun(run, projectId);
    return run;
  }

  runningWorkflows.add(workflow.id);
  try {
    const project = await getProjectById(projectId);
    if (!project) throw new Error("Project not found");

    if (!workflow.enabled) {
      run.status = "skipped";
      run.logs.push({
        step: 0,
        action: "trigger",
        status: "skipped",
        attempt: 0,
        durationMs: 0,
        message: "Workflow is disabled",
      });
      return run;
    }

    const evaluation = evaluateConditions(workflow.conditions, payload);
    if (!evaluation.passed) {
      run.status = "skipped";
      run.logs.push({
        step: 0,
        action: "condition",
        status: "skipped",
        attempt: 0,
        durationMs: 0,
        message: `Condition not met: ${evaluation.failed?.field} ${evaluation.failed?.operator} ${evaluation.failed?.value ?? ""}`.trim(),
      });
      return run;
    }

    const context: ActionContext = {
      projectId,
      owner: project.owner,
      payload,
      runId: run.id,
    };

    for (let index = 0; index < workflow.actions.length; index++) {
      const action = workflow.actions[index];
      const maxAttempts = 1 + Math.max(0, Number(action.retries ?? 0));
      let done = false;
      for (let attempt = 1; attempt <= maxAttempts && !done; attempt++) {
        run.attempts++;
        const started = Date.now();
        try {
          const message = await executeAction(action, context);
          run.logs.push({
            step: index + 1,
            action: action.type,
            status: "success",
            attempt,
            durationMs: Date.now() - started,
            message,
          });
          done = true;
        } catch (error) {
          const message = error instanceof Error ? error.message : "Action failed";
          run.logs.push({
            step: index + 1,
            action: action.type,
            status: "failed",
            attempt,
            durationMs: Date.now() - started,
            message,
          });
          if (attempt < maxAttempts) {
            await new Promise((resolve) =>
              setTimeout(resolve, RETRY_DELAY_MS * attempt),
            );
          } else {
            run.status = "failed";
            run.error = `Action ${index + 1} (${action.type}): ${message}`;
            // Les actions suivantes ne s'exécutent pas.
            for (let rest = index + 1; rest < workflow.actions.length; rest++) {
              run.logs.push({
                step: rest + 1,
                action: workflow.actions[rest].type,
                status: "skipped",
                attempt: 0,
                durationMs: 0,
                message: "Skipped after a failed action",
              });
            }
          }
        }
      }
      if (run.status === "failed") break;
    }

    if (run.status === "running") run.status = "success";
    return run;
  } catch (error) {
    run.status = "failed";
    run.error = error instanceof Error ? error.message : "Workflow failed";
    return run;
  } finally {
    run.finishedAt = new Date().toISOString();
    runningWorkflows.delete(workflow.id);
    await saveRun(run, projectId);
  }
}

/** Run manuel depuis le Studio (droits d'écriture exigés). */
export async function runWorkflowManually(
  owner: string,
  projectId: string,
  workflowId: string,
  payload: Record<string, unknown> = {},
): Promise<WorkflowRun> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const row = await db.get<WorkflowRow>(
    "SELECT * FROM automation_workflows WHERE id = ? AND project_id = ?",
    [workflowId, projectId],
  );
  if (!row) throw new StudioError("Workflow not found", "not_found");
  return executeWorkflow(projectId, rowToWorkflow(row), {
    type: "manual",
    at: new Date().toISOString(),
    ...payload,
  });
}

/**
 * Déclenche les workflows d'événement après une mutation du runtime.
 * N'échoue jamais la requête appelante.
 */
export async function emitAutomationEvent(
  projectId: string,
  tableId: string,
  event: EventKind,
  record: { id: string; data: Record<string, unknown> },
): Promise<number> {
  try {
    const db = await getDb();
    const rows = await db.all<WorkflowRow>(
      "SELECT * FROM automation_workflows WHERE project_id = ? AND enabled = 1 AND trigger_type = 'event'",
      [projectId],
    );
    let ran = 0;
    for (const row of rows) {
      const workflow = rowToWorkflow(row);
      if (workflow.trigger.tableId !== tableId) continue;
      if ((workflow.trigger.event ?? "created") !== event) continue;
      await executeWorkflow(projectId, workflow, {
        type: "event",
        event,
        tableId,
        record: { id: record.id, data: record.data },
      });
      ran++;
    }
    return ran;
  } catch (error) {
    console.error("[automation] event failed", error);
    return 0;
  }
}

/**
 * Exécute les workflows planifiés arrivés à échéance.
 * Appelé par un planificateur externe (cron) via /api/cron/automations.
 */
export async function runDueSchedules(
  now = Date.now(),
): Promise<{ ran: number; skipped: number }> {
  const db = await getDb();
  const rows = await db.all<WorkflowRow>(
    "SELECT * FROM automation_workflows WHERE enabled = 1 AND trigger_type = 'schedule'",
  );
  let ran = 0;
  let skipped = 0;
  for (const row of rows) {
    const workflow = rowToWorkflow(row);
    const everyMinutes = Number(workflow.trigger.everyMinutes ?? 0);
    if (!everyMinutes) {
      skipped++;
      continue;
    }
    const last = await db.get<{ started_at: string }>(
      "SELECT started_at FROM automation_runs WHERE workflow_id = ? ORDER BY started_at DESC LIMIT 1",
      [workflow.id],
    );
    const dueAt = last
      ? Date.parse(last.started_at) + everyMinutes * 60_000
      : 0;
    if (now < dueAt) {
      skipped++;
      continue;
    }
    await executeWorkflow(workflow.projectId, workflow, {
      type: "schedule",
      at: new Date(now).toISOString(),
    });
    ran++;
  }
  return { ran, skipped };
}
