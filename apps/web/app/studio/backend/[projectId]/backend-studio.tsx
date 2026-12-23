"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type {
  BackendAccess,
  BackendLog,
  BackendMethod,
  BackendOperation,
  BackendRoute,
} from "@/lib/studio-backend";
import type { EnvEnvironment, EnvVarSummary } from "@/lib/env-vars";
import type { BackendFunction } from "@/lib/studio-functions";
import type { AppRole, AppUser } from "@/lib/studio-auth";
import type { BackendMiddleware } from "@/lib/studio-middleware";
import type { ProjectDocs } from "@/lib/studio-docs";
import AuthBuilder from "./auth-builder";
import ApiExplorer from "./api-explorer";
import DocsView from "./docs-view";
import FunctionBuilder from "./function-builder";
import MiddlewareBuilder from "./middleware-builder";

type TableOption = { id: string; name: string };

type StudioView = "api" | "explorer" | "functions" | "auth" | "middleware" | "docs";

const METHODS: BackendMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const OPERATIONS: BackendOperation[] = [
  "list",
  "get",
  "create",
  "update",
  "delete",
];

type TestResult = {
  status: number;
  durationMs: number;
  body: string;
  headers?: Record<string, string>;
};

/** Permissions d'un endpoint : accès + rôle applicatif requis. */
function RoutePermissions({
  projectId,
  route,
  roles,
  onUpdated,
}: {
  projectId: string;
  route: BackendRoute;
  roles: AppRole[];
  onUpdated: (route: BackendRoute) => void;
}) {
  const [access, setAccess] = useState<BackendAccess>(route.access);
  const [requiredRole, setRequiredRole] = useState(route.requiredRole ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/routes/${route.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ access, requiredRole: requiredRole || null }),
        },
      );
      const data = (await response.json()) as {
        route?: BackendRoute;
        message?: string;
      };
      if (!response.ok || !data.route) {
        throw new Error(data.message ?? "Could not save permissions");
      }
      onUpdated(data.route);
      setSaved(true);
    } catch (permissionError) {
      setError(
        permissionError instanceof Error
          ? permissionError.message
          : "Could not save permissions",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bk-permissions">
      <p className="db-section-label">Permissions</p>
      <div className="bk-inline-form">
        <select
          className="db-input"
          value={access}
          onChange={(event) => setAccess(event.target.value as BackendAccess)}
        >
          <option value="public">Public</option>
          <option value="authenticated">Authenticated</option>
          <option value="admin">Admin only</option>
        </select>
        <select
          className="db-input"
          value={requiredRole}
          onChange={(event) => setRequiredRole(event.target.value)}
          title="App role required (Authentication Builder)"
        >
          <option value="">No required role</option>
          {roles.map((role) => (
            <option key={role.id} value={role.name}>
              {role.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={() => void save()}
          disabled={busy}
        >
          {busy ? "Saving…" : "Save permissions"}
        </button>
        {saved && <span className="db-flag">saved</span>}
      </div>
      {error && <p className="db-error">{error}</p>}
    </div>
  );
}

export default function BackendStudio({
  projectId,
  projectName,
  tables,
  initialRoutes,
  initialLogs,
  initialEnvVars,
  initialFunctions,
  initialUsers,
  initialRoles,
  initialMiddleware,
  docs,
}: {
  projectId: string;
  projectName: string;
  tables: TableOption[];
  initialRoutes: BackendRoute[];
  initialLogs: BackendLog[];
  initialEnvVars: EnvVarSummary[];
  initialFunctions: BackendFunction[];
  initialUsers: AppUser[];
  initialRoles: AppRole[];
  initialMiddleware: BackendMiddleware[];
  docs: ProjectDocs;
}) {
  const [view, setView] = useState<StudioView>("api");
  const [routes, setRoutes] = useState(initialRoutes);
  const [logs, setLogs] = useState(initialLogs);
  const [envVars, setEnvVars] = useState(initialEnvVars);
  const [envKey, setEnvKey] = useState("");
  const [envValue, setEnvValue] = useState("");
  const [envEnvironment, setEnvEnvironment] =
    useState<EnvEnvironment>("development");
  const [envBusy, setEnvBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialRoutes[0]?.id ?? null,
  );
  const [error, setError] = useState<string | null>(null);

  // Formulaire de création
  const [showForm, setShowForm] = useState(false);
  const [method, setMethod] = useState<BackendMethod>("GET");
  const [path, setPath] = useState("/products");
  const [tableId, setTableId] = useState(tables[0]?.id ?? "");
  const [operation, setOperation] = useState<BackendOperation>("list");
  const [access, setAccess] = useState<BackendAccess>("public");
  const [creating, setCreating] = useState(false);

  // Console de test
  const [idValue, setIdValue] = useState("");
  const [headersInput, setHeadersInput] = useState("{}");
  const [bodyInput, setBodyInput] = useState(
    '{\n  "data": { "name": "New item", "price": 10 }\n}',
  );
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const selected = routes.find((route) => route.id === selectedId) ?? null;

  const errorCount = logs.filter((log) => log.status >= 400).length;
  const stats: Array<[string, number]> = [
    ["Routes", routes.length],
    ["Functions", initialFunctions.length],
    ["App users", initialUsers.length],
    ["Middleware", initialMiddleware.length],
    ["Errors logged", errorCount],
  ];

  /** Suggestions d'endpoints prêts à tester pour la première table. */
  const examples = (() => {
    const table = tables[0];
    if (!table) return [];
    const slug = table.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return [
      { method: "GET" as BackendMethod, path: `/${slug}`, operation: "list" as BackendOperation },
      { method: "POST" as BackendMethod, path: `/${slug}`, operation: "create" as BackendOperation },
      { method: "GET" as BackendMethod, path: `/${slug}/:id`, operation: "get" as BackendOperation },
      { method: "PUT" as BackendMethod, path: `/${slug}/:id`, operation: "update" as BackendOperation },
      { method: "DELETE" as BackendMethod, path: `/${slug}/:id`, operation: "delete" as BackendOperation },
    ];
  })();

  const refreshLogs = useCallback(async () => {
    try {
      const response = await fetch(`/api/studio/backend/${projectId}/logs`);
      if (response.ok) {
        const data = (await response.json()) as { logs: BackendLog[] };
        setLogs(data.logs);
      }
    } catch {
      // logs best effort
    }
  }, [projectId]);

  const saveEnv = async () => {
    if (envBusy || !envKey.trim() || !envValue) return;
    setEnvBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/studio/backend/${projectId}/env`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          key: envKey,
          value: envValue,
          environment: envEnvironment,
        }),
      });
      const data = (await response.json()) as {
        envVar?: EnvVarSummary;
        message?: string;
      };
      if (!response.ok || !data.envVar) {
        throw new Error(data.message ?? "Could not save");
      }
      const saved = data.envVar;
      setEnvVars((list) => [
        ...list.filter((item) => item.id !== saved.id),
        saved,
      ]);
      setEnvKey("");
      setEnvValue("");
    } catch (envError) {
      setError(
        envError instanceof Error ? envError.message : "Could not save",
      );
    } finally {
      setEnvBusy(false);
    }
  };

  const removeEnv = async (id: string) => {
    if (!window.confirm("Delete this environment variable?")) return;
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/env/${id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Could not delete");
      setEnvVars((list) => list.filter((item) => item.id !== id));
    } catch (envError) {
      setError(
        envError instanceof Error ? envError.message : "Could not delete",
      );
    }
  };

  const create = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const response = await fetch(`/api/studio/backend/${projectId}/routes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method, path, tableId, operation, access }),
      });
      const data = (await response.json()) as {
        route?: BackendRoute;
        message?: string;
      };
      if (!response.ok || !data.route) {
        throw new Error(data.message ?? "Could not create the route");
      }
      setRoutes((list) => [...list, data.route as BackendRoute]);
      setSelectedId(data.route.id);
      setShowForm(false);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Could not create the route",
      );
    } finally {
      setCreating(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this route?")) return;
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/routes/${id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Could not delete the route");
      setRoutes((list) => list.filter((route) => route.id !== id));
      if (selectedId === id) setSelectedId(null);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete the route",
      );
    }
  };

  const sendTest = async () => {
    if (!selected || testing) return;
    setTesting(true);
    setTestResult(null);
    const started = performance.now();
    try {
      let extraHeaders: Record<string, string> = {};
      if (headersInput.trim()) {
        try {
          const parsed = JSON.parse(headersInput) as Record<string, unknown>;
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            extraHeaders = Object.fromEntries(
              Object.entries(parsed).map(([key, value]) => [key, String(value)]),
            );
          }
        } catch {
          throw new Error("Headers must be valid JSON");
        }
      }
      const resolved = selected.path.includes(":id")
        ? selected.path.replace(":id", idValue.trim() || "missing-id")
        : selected.path;
      const url = `/api/app/${projectId}${resolved}`;
      const hasBody =
        selected.method === "POST" ||
        selected.method === "PUT" ||
        selected.method === "PATCH";
      const response = await fetch(url, {
        method: selected.method,
        headers: {
          ...(hasBody ? { "content-type": "application/json" } : {}),
          ...extraHeaders,
        },
        body: hasBody ? bodyInput : undefined,
      });
      const text = await response.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // garde le texte brut
      }
      setTestResult({
        status: response.status,
        durationMs: Math.round(performance.now() - started),
        body: formatted,
        headers: Object.fromEntries(response.headers.entries()),
      });
      await refreshLogs();
    } catch (testError) {
      setTestResult({
        status: 0,
        durationMs: Math.round(performance.now() - started),
        body:
          testError instanceof Error ? testError.message : "Request failed",
        headers: {},
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="db-studio">
      <header className="db-header">
        <Link className="db-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <span className="db-crumb">Backend Studio · {projectName}</span>
        <nav className="db-nav">
          <Link href={`/studio/design?project=${projectId}`}>← Design Studio</Link>
          <Link href={`/studio/database/${projectId}`}>Database Studio</Link>
          <Link href={`/studio/automation/${projectId}`}>Automation Studio</Link>
          <Link href="/dashboard">Dashboard</Link>
        </nav>
      </header>

      <div className="db-body">
        <aside className="db-side">
          <div className="db-side-head">
            <span>API routes</span>
            <button
              type="button"
              className="db-icon-btn"
              title="New route"
              onClick={() => setShowForm((value) => !value)}
            >
              +
            </button>
          </div>

          {showForm && (
            <div className="bk-form">
              <select
                className="db-input"
                value={method}
                onChange={(event) => setMethod(event.target.value as BackendMethod)}
              >
                {METHODS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <input
                className="db-input"
                placeholder="/products or /products/:id"
                value={path}
                onChange={(event) => setPath(event.target.value)}
              />
              <select
                className="db-input"
                value={tableId}
                onChange={(event) => setTableId(event.target.value)}
              >
                {tables.map((table) => (
                  <option key={table.id} value={table.id}>
                    {table.name}
                  </option>
                ))}
              </select>
              <select
                className="db-input"
                value={operation}
                onChange={(event) =>
                  setOperation(event.target.value as BackendOperation)
                }
              >
                {OPERATIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <select
                className="db-input"
                value={access}
                onChange={(event) =>
                  setAccess(event.target.value as BackendAccess)
                }
                title="Who can call this endpoint"
              >
                <option value="public">Public</option>
                <option value="authenticated">Authenticated</option>
                <option value="admin">Admin only</option>
              </select>
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={create}
                disabled={creating || !tables.length}
              >
                {creating ? "Creating…" : "Create route"}
              </button>
              {!tables.length && (
                <p className="db-empty">Create a table in the Database Studio first.</p>
              )}
            </div>
          )}

          <ul className="db-table-list">
            {routes.map((route) => (
              <li key={route.id}>
                <button
                  type="button"
                  className={`db-table-item${route.id === selectedId ? " db-table-item-active" : ""}`}
                  onClick={() => {
                    setSelectedId(route.id);
                    setTestResult(null);
                  }}
                >
                  <span className="bk-route-label">
                    <em className={`bk-method bk-method-${route.method.toLowerCase()}`}>
                      {route.method}
                    </em>
                    {route.path}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!routes.length && (
            <p className="db-empty">No route yet. Create your first endpoint.</p>
          )}
        </aside>

        <section className="db-main">
          <div className="bk-stats">
            {stats.map(([label, value]) => (
              <div className="bk-stat" key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div className="bk-tabs">
            {(
              [
                ["api", "API routes"],
                ["explorer", "API Explorer"],
                ["functions", "Functions"],
                ["auth", "Auth"],
                ["middleware", "Middleware"],
                ["docs", "Docs"],
              ] as Array<[StudioView, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`db-tab${view === value ? " db-tab-active" : ""}`}
                onClick={() => setView(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {view === "api" && (
            <>
          {error && <p className="db-error">{error}</p>}

          {selected ? (
            <>
              <div className="db-main-head">
                <h1>
                  <em className={`bk-method bk-method-${selected.method.toLowerCase()}`}>
                    {selected.method}
                  </em>{" "}
                  {selected.path}
                </h1>
                <button
                  type="button"
                  className="db-btn db-btn-danger"
                  onClick={() => remove(selected.id)}
                >
                  Delete route
                </button>
              </div>

              <dl className="bk-details">
                <div>
                  <dt>Table</dt>
                  <dd>{selected.tableName ?? selected.tableId ?? "—"}</dd>
                </div>
                <div>
                  <dt>Operation</dt>
                  <dd>{selected.operation}</dd>
                </div>
                <div>
                  <dt>Access</dt>
                  <dd>{selected.access}</dd>
                </div>
                <div>
                  <dt>Runtime URL</dt>
                  <dd>
                    <code>/api/app/{projectId}{selected.path}</code>
                  </dd>
                </div>
              </dl>

              <RoutePermissions
                key={selected.id}
                projectId={projectId}
                route={selected}
                roles={initialRoles}
                onUpdated={(updated) =>
                  setRoutes((list) =>
                    list.map((route) =>
                      route.id === updated.id ? updated : route,
                    ),
                  )
                }
              />

              <div className="bk-test">
                <p className="db-section-label">Test this endpoint</p>
                {selected.path.includes(":id") && (
                  <input
                    className="db-input"
                    placeholder="Record id for :id"
                    value={idValue}
                    onChange={(event) => setIdValue(event.target.value)}
                  />
                )}
                <label className="db-field bk-headers-field">
                  <span>Headers (JSON)</span>
                  <textarea
                    className="db-input bk-body-input"
                    rows={2}
                    spellCheck={false}
                    placeholder={'{ "authorization": "Bearer …" }'}
                    value={headersInput}
                    onChange={(event) => setHeadersInput(event.target.value)}
                  />
                </label>
                {(selected.method === "POST" ||
                  selected.method === "PUT" ||
                  selected.method === "PATCH") && (
                  <textarea
                    className="db-input bk-body-input"
                    rows={5}
                    spellCheck={false}
                    value={bodyInput}
                    onChange={(event) => setBodyInput(event.target.value)}
                  />
                )}
                <button
                  type="button"
                  className="db-btn db-btn-primary"
                  onClick={sendTest}
                  disabled={testing}
                >
                  {testing ? "Sending…" : `Send ${selected.method}`}
                </button>
              </div>

              {testResult && (
                <div className="bk-response">
                  <div className="bk-response-head">
                    <span
                      className={`bk-status${testResult.status >= 200 && testResult.status < 300 ? " bk-status-ok" : " bk-status-error"}`}
                    >
                      {testResult.status || "ERR"}
                    </span>
                    <span>{testResult.durationMs} ms</span>
                  </div>
                  <pre>{testResult.body}</pre>
                  {testResult.headers &&
                    Object.keys(testResult.headers).length > 0 && (
                      <details className="bk-response-headers">
                        <summary>Response headers</summary>
                        <pre>
                          {Object.entries(testResult.headers)
                            .map(([key, value]) => `${key}: ${value}`)
                            .join("\n")}
                        </pre>
                      </details>
                    )}
                </div>
              )}
            </>
          ) : (
            <div className="db-blank">
              <p>
                {routes.length
                  ? "No route selected."
                  : "No endpoint yet - your API is empty."}
              </p>
              {!routes.length && examples.length > 0 && (
                <>
                  <p className="db-erd-hint">
                    Start from an example on table « {tables[0].name} » :
                  </p>
                  <div className="bk-examples">
                    {examples.map((example) => (
                      <button
                        key={`${example.method}-${example.path}`}
                        type="button"
                        className="db-btn"
                        onClick={() => {
                          setMethod(example.method);
                          setPath(example.path);
                          setOperation(example.operation);
                          setTableId(tables[0].id);
                          setShowForm(true);
                        }}
                      >
                        <em
                          className={`bk-method bk-method-${example.method.toLowerCase()}`}
                        >
                          {example.method}
                        </em>{" "}
                        {example.path}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={() => setShowForm(true)}
                disabled={!tables.length}
              >
                {routes.length ? "Create an endpoint" : "Create your first endpoint"}
              </button>
              {!tables.length && (
                <p className="db-erd-hint">
                  Create a table in the Database Studio first.
                </p>
              )}
            </div>
          )}

          <div className="bk-logs">
            <p className="db-section-label">Environment variables</p>
            <p className="db-erd-hint">
              Stored encrypted (AES-256-GCM) · values are never sent back to the
              browser.
            </p>
            <div className="bk-env-form">
              <select
                className="db-input"
                value={envEnvironment}
                onChange={(event) =>
                  setEnvEnvironment(event.target.value as EnvEnvironment)
                }
              >
                <option value="development">development</option>
                <option value="preview">preview</option>
                <option value="production">production</option>
              </select>
              <input
                className="db-input"
                placeholder="DATABASE_URL"
                value={envKey}
                onChange={(event) => setEnvKey(event.target.value.toUpperCase())}
              />
              <input
                className="db-input"
                type="password"
                placeholder="value"
                value={envValue}
                onChange={(event) => setEnvValue(event.target.value)}
              />
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={saveEnv}
                disabled={envBusy}
              >
                {envBusy ? "Saving…" : "Save"}
              </button>
            </div>
            {envVars.length ? (
              <table className="db-table">
                <thead>
                  <tr>
                    <th>Key</th>
                    <th>Environment</th>
                    <th>Value</th>
                    <th>Updated</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {envVars.map((envVar) => (
                    <tr key={envVar.id}>
                      <td>{envVar.key}</td>
                      <td>{envVar.environment}</td>
                      <td>
                        <code>{envVar.maskedValue}</code>
                      </td>
                      <td>{new Date(envVar.updatedAt).toLocaleDateString()}</td>
                      <td className="db-cell-actions">
                        <button
                          type="button"
                          className="db-icon-btn db-icon-danger"
                          title="Delete"
                          onClick={() => removeEnv(envVar.id)}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="db-empty">No environment variable yet.</p>
            )}
          </div>

          <div className="bk-logs">
            <p className="db-section-label">Recent executions</p>
            {logs.length ? (
              <table className="db-table">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>Path</th>
                    <th>Status</th>
                    <th>Duration</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td>{log.method}</td>
                      <td>{log.path}</td>
                      <td>{log.status}</td>
                      <td>{log.durationMs} ms</td>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="db-empty">No execution yet.</p>
            )}
          </div>
            </>
          )}

          {view === "explorer" && (
            <ApiExplorer projectId={projectId} routes={routes} />
          )}
          {view === "functions" && (
            <FunctionBuilder
              projectId={projectId}
              initialFunctions={initialFunctions}
              roles={initialRoles}
            />
          )}
          {view === "auth" && (
            <AuthBuilder
              projectId={projectId}
              initialUsers={initialUsers}
              initialRoles={initialRoles}
            />
          )}
          {view === "middleware" && (
            <MiddlewareBuilder
              projectId={projectId}
              initialMiddleware={initialMiddleware}
            />
          )}
          {view === "docs" && (
            <DocsView projectId={projectId} docs={docs} />
          )}
        </section>
      </div>
    </div>
  );
}
