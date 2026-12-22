"use client";

import { useState } from "react";
import type { BackendMiddleware, MiddlewareType } from "@/lib/studio-middleware";

const TYPES: Array<{ value: MiddlewareType; label: string; hint: string }> = [
  { value: "cors", label: "CORS", hint: "Origines autorisées + preflight OPTIONS" },
  { value: "header", label: "Response header", hint: "Ajoute un en-tête à chaque réponse" },
  { value: "rate_limit", label: "Rate limit", hint: "Limite de requêtes par minute et par IP" },
  { value: "auth", label: "Require auth", hint: "Exige une identité (app ou Space Craft)" },
];

/**
 * Middleware du runtime : ordre d'application, activation, configuration.
 */
export default function MiddlewareBuilder({
  projectId,
  initialMiddleware,
}: {
  projectId: string;
  initialMiddleware: BackendMiddleware[];
}) {
  const [list, setList] = useState(initialMiddleware);
  const [type, setType] = useState<MiddlewareType>("cors");
  const [name, setName] = useState("CORS");
  const [config, setConfig] = useState<Record<string, string>>({
    origin: "*",
    name: "X-Powered-By",
    value: "SpaceCraft",
    perMinute: "60",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/middleware`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: name.trim() || type,
            type,
            config:
              type === "header"
                ? { name: config.name, value: config.value }
                : type === "cors"
                  ? { origin: config.origin }
                  : type === "rate_limit"
                    ? { perMinute: Number(config.perMinute) }
                    : {},
          }),
        },
      );
      const data = (await response.json()) as {
        middleware?: BackendMiddleware;
        message?: string;
      };
      if (!response.ok || !data.middleware) {
        throw new Error(data.message ?? "Could not create middleware");
      }
      setList((current) => [...current, data.middleware as BackendMiddleware]);
    } catch (createError) {
      setError(
        createError instanceof Error ? createError.message : "Create failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (middleware: BackendMiddleware) => {
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/middleware/${middleware.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ enabled: !middleware.enabled }),
        },
      );
      if (!response.ok) throw new Error("Could not update middleware");
      const data = (await response.json()) as { middleware: BackendMiddleware };
      setList((current) =>
        current.map((item) =>
          item.id === data.middleware.id ? data.middleware : item,
        ),
      );
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Failed");
    }
  };

  const remove = async (middleware: BackendMiddleware) => {
    if (!window.confirm(`Delete middleware "${middleware.name}"?`)) return;
    try {
      const response = await fetch(
        `/api/studio/backend/${projectId}/middleware/${middleware.id}`,
        { method: "DELETE" },
      );
      if (!response.ok) throw new Error("Could not delete middleware");
      setList((current) => current.filter((item) => item.id !== middleware.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed");
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const other = list[index + direction];
    const current = list[index];
    if (!other || !current) return;
    try {
      await Promise.all([
        fetch(`/api/studio/backend/${projectId}/middleware/${current.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ position: other.position }),
        }),
        fetch(`/api/studio/backend/${projectId}/middleware/${other.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ position: current.position }),
        }),
      ]);
      setList((items) => {
        const next = [...items];
        [next[index], next[index + direction]] = [next[index + direction], next[index]];
        return next;
      });
    } catch {
      setError("Could not reorder middleware");
    }
  };

  const selectedType = TYPES.find((item) => item.value === type);

  return (
    <div className="bk-advanced-main">
      {error && <p className="db-error">{error}</p>}
      <section>
        <p className="db-section-label">Add middleware</p>
        <div className="bk-inline-form">
          <select
            className="db-input"
            value={type}
            onChange={(event) => {
              const next = event.target.value as MiddlewareType;
              setType(next);
              setName(TYPES.find((item) => item.value === next)?.label ?? next);
            }}
          >
            {TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <input
            className="db-input"
            placeholder="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          {type === "cors" && (
            <input
              className="db-input"
              placeholder="origin (https://… or *)"
              value={config.origin}
              onChange={(event) =>
                setConfig((current) => ({ ...current, origin: event.target.value }))
              }
            />
          )}
          {type === "header" && (
            <>
              <input
                className="db-input"
                placeholder="Header name"
                value={config.name}
                onChange={(event) =>
                  setConfig((current) => ({ ...current, name: event.target.value }))
                }
              />
              <input
                className="db-input"
                placeholder="Value"
                value={config.value}
                onChange={(event) =>
                  setConfig((current) => ({ ...current, value: event.target.value }))
                }
              />
            </>
          )}
          {type === "rate_limit" && (
            <input
              className="db-input"
              type="number"
              min={1}
              max={10000}
              value={config.perMinute}
              onChange={(event) =>
                setConfig((current) => ({
                  ...current,
                  perMinute: event.target.value,
                }))
              }
            />
          )}
          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={() => void create()}
            disabled={busy}
          >
            Add
          </button>
        </div>
        <p className="db-erd-hint">{selectedType?.hint}</p>
      </section>

      <section>
        <p className="db-section-label">
          Applied in order (top to bottom) · {list.length} middleware
        </p>
        {list.length ? (
          <ul className="bk-middleware-list">
            {list.map((middleware, index) => (
              <li key={middleware.id}>
                <span className="db-type">{middleware.type}</span>
                <strong>{middleware.name}</strong>
                <code>{JSON.stringify(middleware.config)}</code>
                <span className="bk-middleware-actions">
                  <button
                    type="button"
                    className="db-icon-btn"
                    disabled={index === 0}
                    onClick={() => void move(index, -1)}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="db-icon-btn"
                    disabled={index === list.length - 1}
                    onClick={() => void move(index, 1)}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="db-btn"
                    onClick={() => void toggle(middleware)}
                  >
                    {middleware.enabled ? "Enabled" : "Disabled"}
                  </button>
                  <button
                    type="button"
                    className="db-icon-btn db-icon-danger"
                    onClick={() => void remove(middleware)}
                  >
                    ✕
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="db-empty">No middleware yet.</p>
        )}
      </section>
    </div>
  );
}
