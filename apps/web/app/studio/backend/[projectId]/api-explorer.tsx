"use client";

import { useState } from "react";
import type { BackendMethod, BackendRoute } from "@/lib/studio-backend";

type Pair = { key: string; value: string };

type ExplorerResponse = {
  status: number;
  durationMs: number;
  size: number;
  headers: Record<string, string>;
  body: string;
};

type HistoryEntry = {
  method: BackendMethod;
  path: string;
  pathId: string;
  query: Pair[];
  headers: Pair[];
  body: string;
  status: number;
  durationMs: number;
  at: string;
};

const METHODS: BackendMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

function pairsToObject(pairs: Pair[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const pair of pairs) {
    if (pair.key.trim()) result[pair.key.trim()] = pair.value;
  }
  return result;
}

/**
 * API Explorer : construit et envoie une requête réelle au runtime du projet
 * (méthode, path, query, headers, body) et garde un historique.
 */
export default function ApiExplorer({
  projectId,
  routes,
}: {
  projectId: string;
  routes: BackendRoute[];
}) {
  const [method, setMethod] = useState<BackendMethod>("GET");
  const [path, setPath] = useState(routes[0]?.path ?? "/products");
  const [pathId, setPathId] = useState("");
  const [query, setQuery] = useState<Pair[]>([]);
  const [headers, setHeaders] = useState<Pair[]>([]);
  const [body, setBody] = useState(
    '{\n  "data": {\n    "name": "New item"\n  }\n}',
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<ExplorerResponse | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const resolvedPath = path.includes(":id")
    ? path.replace(":id", pathId.trim() || "missing-id")
    : path;
  const previewUrl = `/api/app/${projectId}${resolvedPath}${
    query.some((pair) => pair.key.trim())
      ? `?${query
          .filter((pair) => pair.key.trim())
          .map(
            (pair) =>
              `${encodeURIComponent(pair.key.trim())}=${encodeURIComponent(pair.value)}`,
          )
          .join("&")}`
      : ""
  }`;

  const send = async () => {
    if (sending) return;
    setSending(true);
    setError(null);
    setResponse(null);
    const started = performance.now();
    try {
      const extraHeaders = pairsToObject(headers);
      const hasBody = ["POST", "PUT", "PATCH"].includes(method);
      let parsedBody: string | undefined;
      if (hasBody && body.trim()) {
        try {
          JSON.parse(body);
          parsedBody = body;
        } catch {
          throw new Error("Request body is not valid JSON");
        }
      }
      const url = new URL(previewUrl, window.location.origin);
      let result: Response;
      try {
        result = await fetch(url.pathname + url.search, {
          method,
          headers: {
            ...(hasBody ? { "content-type": "application/json" } : {}),
            ...extraHeaders,
          },
          body: parsedBody,
        });
      } catch {
        throw new Error(
          "Could not reach the server. Check your connection and try again.",
        );
      }
      const text = await result.text();
      let formatted = text;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // garde le texte brut (HTML d'erreur, texte, etc.)
      }
      const durationMs = Math.round(performance.now() - started);
      setResponse({
        status: result.status,
        durationMs,
        size: new Blob([text]).size,
        headers: Object.fromEntries(result.headers.entries()),
        body: formatted,
      });
      setHistory((entries) =>
        [
          {
            method,
            path,
            pathId,
            query: query.map((pair) => ({ ...pair })),
            headers: headers.map((pair) => ({ ...pair })),
            body,
            status: result.status,
            durationMs,
            at: new Date().toISOString(),
          },
          ...entries,
        ].slice(0, 8),
      );
    } catch (sendError) {
      setError(
        sendError instanceof Error ? sendError.message : "Request failed",
      );
    } finally {
      setSending(false);
    }
  };

  const pairEditor = (
    label: string,
    pairs: Pair[],
    setPairs: (next: Pair[]) => void,
    placeholderKey: string,
  ) => (
    <div className="explorer-section">
      <p className="db-section-label">{label}</p>
      {pairs.map((pair, index) => (
        <div className="explorer-pair" key={index}>
          <input
            className="db-input"
            placeholder={placeholderKey}
            value={pair.key}
            onChange={(event) =>
              setPairs(
                pairs.map((item, position) =>
                  position === index ? { ...item, key: event.target.value } : item,
                ),
              )
            }
          />
          <input
            className="db-input"
            placeholder="value"
            value={pair.value}
            onChange={(event) =>
              setPairs(
                pairs.map((item, position) =>
                  position === index
                    ? { ...item, value: event.target.value }
                    : item,
                ),
              )
            }
          />
          <button
            type="button"
            className="db-icon-btn"
            title="Remove"
            onClick={() => setPairs(pairs.filter((_, position) => position !== index))}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="db-btn"
        onClick={() => setPairs([...pairs, { key: "", value: "" }])}
      >
        + Add
      </button>
    </div>
  );

  return (
    <div className="bk-advanced-main">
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

      <div className="explorer-bar">
        <select
          className="db-input explorer-method"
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
          className="db-input explorer-path"
          placeholder="/products/:id"
          value={path}
          onChange={(event) => setPath(event.target.value)}
          list="explorer-routes"
        />
        <datalist id="explorer-routes">
          {routes.map((route) => (
            <option key={route.id} value={route.path}>
              {route.method} {route.path}
              {route.tableName ? ` · ${route.tableName}` : ""}
            </option>
          ))}
        </datalist>
        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={() => void send()}
          disabled={sending || !path.trim()}
        >
          {sending ? "Sending…" : "Send"}
        </button>
      </div>

      <p className="db-erd-hint">
        <code>{method}</code> {previewUrl}
      </p>

      {path.includes(":id") && (
        <label className="db-field">
          <span>Value for :id</span>
          <input
            className="db-input"
            placeholder="record id"
            value={pathId}
            onChange={(event) => setPathId(event.target.value)}
          />
        </label>
      )}

      {routes.length > 0 && (
        <div className="explorer-shortcuts">
          {routes.slice(0, 8).map((route) => (
            <button
              key={route.id}
              type="button"
              className="db-btn"
              onClick={() => {
                setMethod(route.method);
                setPath(route.path);
              }}
            >
              <em className={`bk-method bk-method-${route.method.toLowerCase()}`}>
                {route.method}
              </em>{" "}
              {route.path}
            </button>
          ))}
        </div>
      )}

      {pairEditor("Query parameters", query, setQuery, "page")}
      {pairEditor("Headers", headers, setHeaders, "authorization")}

      {["POST", "PUT", "PATCH"].includes(method) && (
        <div className="explorer-section">
          <p className="db-section-label">Request body (JSON)</p>
          <textarea
            className="db-input bk-body-input"
            rows={8}
            spellCheck={false}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        </div>
      )}

      {response && (
        <div className="bk-response">
          <div className="bk-response-head">
            <span
              className={`bk-status${response.status >= 200 && response.status < 300 ? " bk-status-ok" : " bk-status-error"}`}
            >
              {response.status}
            </span>
            <span>{response.durationMs} ms</span>
            <span>{response.size} B</span>
          </div>
          <pre>{response.body}</pre>
          <details className="bk-response-headers">
            <summary>Response headers</summary>
            <pre>
              {Object.entries(response.headers)
                .map(([key, value]) => `${key}: ${value}`)
                .join("\n")}
            </pre>
          </details>
        </div>
      )}

      {history.length > 0 && (
        <div className="explorer-section">
          <p className="db-section-label">History</p>
          <ul className="explorer-history">
            {history.map((entry, index) => (
              <li key={index}>
                <button
                  type="button"
                  onClick={() => {
                    // Rejoue la requête complète : méthode, chemin, :id,
                    // query params, headers et corps JSON.
                    setMethod(entry.method);
                    setPath(entry.path);
                    setPathId(entry.pathId);
                    setQuery(entry.query.map((pair) => ({ ...pair })));
                    setHeaders(entry.headers.map((pair) => ({ ...pair })));
                    setBody(entry.body);
                    setError(null);
                  }}
                >
                  <em
                    className={`bk-method bk-method-${entry.method.toLowerCase()}`}
                  >
                    {entry.method}
                  </em>
                  <code>
                    {entry.path}
                    {entry.query.some((pair) => pair.key.trim())
                      ? `?${entry.query
                          .filter((pair) => pair.key.trim())
                          .map((pair) => `${pair.key}=${pair.value}`)
                          .join("&")}`
                      : ""}
                  </code>
                  <span
                    className={
                      entry.status >= 200 && entry.status < 300
                        ? "bk-status-ok"
                        : "bk-status-error"
                    }
                  >
                    {entry.status}
                  </span>
                  <span>{entry.durationMs} ms</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
