"use client";

import { useState } from "react";
import type { BackendAccess } from "@/lib/studio-backend";
import type { AppRole } from "@/lib/studio-auth";
import type { BackendFunction } from "@/lib/studio-functions";

type RunResult = {
  ok: boolean;
  status: number;
  body: unknown;
  logs: Array<{ level: string; message: string }>;
  durationMs: number;
  error?: string;
};

/**
 * Function Builder : éditeur de code JavaScript exécuté dans la sandbox
 * (worker + VM, timeout, limites mémoire) avec console de test.
 */
export default function FunctionBuilder({
  projectId,
  initialFunctions,
  roles,
}: {
  projectId: string;
  initialFunctions: BackendFunction[];
  roles: AppRole[];
}) {
  const [functions, setFunctions] = useState(initialFunctions);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialFunctions[0]?.id ?? null,
  );
  const [draft, setDraft] = useState(() => {
    const first = initialFunctions[0];
    return {
      name: first?.name ?? "",
      method: first?.method ?? "POST",
      path: first?.path ?? "/hello",
      timeoutMs: first?.timeoutMs ?? 2000,
      access: (first?.access ?? "public") as BackendAccess,
      requiredRole: first?.requiredRole ?? "",
      code: first?.code ?? "",
    };
  });
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputBody, setInputBody] = useState('{\n  "name": "Space"\n}');
  const [result, setResult] = useState<RunResult | null>(null);

  const selected = functions.find((fn) => fn.id === selectedId) ?? null;

  const select = (fn: BackendFunction) => {
    setSelectedId(fn.id);
    setDraft({
      name: fn.name,
      method: fn.method,
      path: fn.path,
      timeoutMs: fn.timeoutMs,
      access: fn.access,
      requiredRole: fn.requiredRole ?? "",
      code: fn.code,
    });
    setResult(null);
    setError(null);
    setCreating(false);
  };

  const startCreate = () => {
    setCreating(true);
    setSelectedId(null);
    setDraft({
      name: "New function",
      method: "POST",
      path: "/hello",
      timeoutMs: 2000,
      access: "public",
      requiredRole: "",
      code:
        '// input = { method, path, params, query, body, user, env }\nreturn {\n  status: 200,\n  body: { message: "Hello", received: input.body },\n};\n',
    });
    setResult(null);
    setError(null);
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        creating
          ? `/api/studio/backend/${projectId}/functions`
          : `/api/studio/backend/${projectId}/functions/${selectedId}`,
        {
          method: creating ? "POST" : "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draft),
        },
      );
      const data = (await response.json()) as {
        fn?: BackendFunction;
        message?: string;
      };
      if (!response.ok || !data.fn) {
        throw new Error(data.message ?? "Could not save the function");
      }
      const saved = data.fn;
      setFunctions((list) =>
        creating
          ? [...list, saved]
          : list.map((fn) => (fn.id === saved.id ? saved : fn)),
      );
      setSelectedId(saved.id);
      setCreating(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (!selectedId || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      let body: unknown = null;
      if (inputBody.trim()) {
        try {
          body = JSON.parse(inputBody);
        } catch {
          throw new Error("Test input is not valid JSON");
        }
      }
      const response = await fetch(
        `/api/studio/backend/${projectId}/functions/${selectedId}/run`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ body }),
        },
      );
      const data = (await response.json()) as RunResult & { message?: string };
      if (!response.ok && !data.status) {
        throw new Error(data.message ?? "Run failed");
      }
      setResult(data);
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : "Run failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!selectedId || !window.confirm("Delete this function?")) return;
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/functions/${selectedId}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Could not delete");
      const remaining = functions.filter((fn) => fn.id !== selectedId);
      setFunctions(remaining);
      setSelectedId(remaining[0]?.id ?? null);
      if (remaining[0]) select(remaining[0]);
      else setCreating(false);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Delete failed",
      );
    }
  };

  return (
    <div className="bk-advanced">
      <aside className="bk-advanced-side">
        <div className="db-side-head">
          <span>Functions</span>
          <button
            type="button"
            className="db-icon-btn"
            title="New function"
            onClick={startCreate}
          >
            +
          </button>
        </div>
        <ul className="db-table-list">
          {functions.map((fn) => (
            <li key={fn.id}>
              <button
                type="button"
                className={`db-table-item${fn.id === selectedId ? " db-table-item-active" : ""}`}
                onClick={() => select(fn)}
              >
                <span className="bk-route-label">
                  <em className={`bk-method bk-method-${fn.method.toLowerCase()}`}>
                    {fn.method}
                  </em>
                  {fn.path}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!functions.length && (
          <p className="db-empty">No function yet. Create your first one.</p>
        )}
      </aside>

      <div className="bk-advanced-main">
        {error && <p className="db-error">{error}</p>}
        {creating || selected ? (
          <>
            <div className="bk-fn-meta">
              <input
                className="db-input"
                placeholder="Function name"
                value={draft.name}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, name: event.target.value }))
                }
              />
              <select
                className="db-input"
                value={draft.method}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    method: event.target.value as typeof current.method,
                  }))
                }
              >
                {(["GET", "POST", "PUT", "PATCH", "DELETE"] as const).map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
              <input
                className="db-input"
                placeholder="/hello"
                value={draft.path}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, path: event.target.value }))
                }
              />
              <label className="db-check" title="Execution timeout">
                timeout
                <input
                  className="db-input bk-timeout"
                  type="number"
                  min={100}
                  max={10000}
                  step={100}
                  value={draft.timeoutMs}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      timeoutMs: Number(event.target.value),
                    }))
                  }
                />
                ms
              </label>
              <select
                className="db-input"
                value={draft.access}
                title="Who can call this function"
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    access: event.target.value as BackendAccess,
                  }))
                }
              >
                <option value="public">Public</option>
                <option value="authenticated">Authenticated</option>
                <option value="admin">Admin only</option>
              </select>
              <select
                className="db-input"
                value={draft.requiredRole}
                title="App role required"
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    requiredRole: event.target.value,
                  }))
                }
              >
                <option value="">No required role</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.name}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bk-code-editor">
              <div className="bk-code-head">
                <span>index.js</span>
                <span className="db-count">
                  sandboxed · no fs, no network, no require
                </span>
              </div>
              <textarea
                className="bk-code-input"
                spellCheck={false}
                rows={16}
                value={draft.code}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, code: event.target.value }))
                }
                onKeyDown={(event) => {
                  if (event.key === "Tab") {
                    event.preventDefault();
                    const target = event.currentTarget;
                    const { selectionStart, selectionEnd, value } = target;
                    const next = `${value.slice(0, selectionStart)}  ${value.slice(selectionEnd)}`;
                    setDraft((current) => ({ ...current, code: next }));
                    requestAnimationFrame(() => {
                      target.selectionStart = selectionStart + 2;
                      target.selectionEnd = selectionStart + 2;
                    });
                  }
                  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault();
                    void run();
                  }
                }}
              />
            </div>

            <div className="bk-fn-actions">
              <button
                type="button"
                className="db-btn db-btn-primary"
                onClick={() => void save()}
                disabled={busy}
              >
                {busy ? "Working…" : creating ? "Create function" : "Save"}
              </button>
              <button
                type="button"
                className="db-btn"
                onClick={() => void run()}
                disabled={busy || creating || !selectedId}
                title="Ctrl+Enter"
              >
                ▶ Run (Ctrl+Enter)
              </button>
              {!creating && (
                <button
                  type="button"
                  className="db-btn db-btn-danger"
                  onClick={() => void remove()}
                >
                  Delete
                </button>
              )}
            </div>

            {!creating && (
              <div className="bk-test">
                <p className="db-section-label">Test input (body JSON)</p>
                <textarea
                  className="db-input bk-body-input"
                  rows={4}
                  spellCheck={false}
                  value={inputBody}
                  onChange={(event) => setInputBody(event.target.value)}
                />
              </div>
            )}

            {result && (
              <div className="bk-response">
                <div className="bk-response-head">
                  <span
                    className={`bk-status${result.ok ? " bk-status-ok" : " bk-status-error"}`}
                  >
                    {result.status}
                  </span>
                  <span>{result.durationMs} ms</span>
                  {result.error && <span className="db-error">{result.error}</span>}
                </div>
                <pre>{JSON.stringify(result.body, null, 2)}</pre>
                {result.logs.length > 0 && (
                  <pre className="bk-logs-output">
                    {result.logs
                      .map((log) => `[${log.level}] ${log.message}`)
                      .join("\n")}
                  </pre>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="db-blank">
            <p>No function selected.</p>
            <button
              type="button"
              className="db-btn db-btn-primary"
              onClick={startCreate}
            >
              Create your first function
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
