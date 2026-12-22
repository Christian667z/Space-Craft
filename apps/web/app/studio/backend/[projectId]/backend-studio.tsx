"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type {
  BackendLog,
  BackendMethod,
  BackendOperation,
  BackendRoute,
} from "@/lib/studio-backend";

type TableOption = { id: string; name: string };

const METHODS: BackendMethod[] = ["GET", "POST", "PATCH", "DELETE"];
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
};

export default function BackendStudio({
  projectId,
  projectName,
  tables,
  initialRoutes,
  initialLogs,
}: {
  projectId: string;
  projectName: string;
  tables: TableOption[];
  initialRoutes: BackendRoute[];
  initialLogs: BackendLog[];
}) {
  const [routes, setRoutes] = useState(initialRoutes);
  const [logs, setLogs] = useState(initialLogs);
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
  const [creating, setCreating] = useState(false);

  // Console de test
  const [idValue, setIdValue] = useState("");
  const [bodyInput, setBodyInput] = useState(
    '{\n  "data": { "name": "New item", "price": 10 }\n}',
  );
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const selected = routes.find((route) => route.id === selectedId) ?? null;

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

  const create = async () => {
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const response = await fetch(`/api/studio/backend/${projectId}/routes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method, path, tableId, operation }),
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
      const resolved = selected.path.includes(":id")
        ? selected.path.replace(":id", idValue.trim() || "missing-id")
        : selected.path;
      const url = `/api/app/${projectId}${resolved}`;
      const hasBody = selected.method === "POST" || selected.method === "PATCH";
      const response = await fetch(url, {
        method: selected.method,
        headers: hasBody ? { "content-type": "application/json" } : undefined,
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
      });
      await refreshLogs();
    } catch (testError) {
      setTestResult({
        status: 0,
        durationMs: Math.round(performance.now() - started),
        body:
          testError instanceof Error ? testError.message : "Request failed",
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
          <Link href={`/studio?project=${projectId}`}>← Design Studio</Link>
          <Link href={`/studio/database/${projectId}`}>Database Studio</Link>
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
                  <dt>Runtime URL</dt>
                  <dd>
                    <code>/api/app/{projectId}{selected.path}</code>
                  </dd>
                </div>
              </dl>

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
                {(selected.method === "POST" || selected.method === "PATCH") && (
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
                </div>
              )}
            </>
          ) : (
            <div className="db-blank">
              <p>No route selected.</p>
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={() => setShowForm(true)}
              >
                Create your first endpoint
              </button>
            </div>
          )}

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
        </section>
      </div>
    </div>
  );
}
