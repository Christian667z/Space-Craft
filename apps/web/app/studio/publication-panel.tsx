"use client";

import { useCallback, useEffect, useState } from "react";
import type { Deployment } from "@/lib/deployments";

/**
 * Publication full-stack : versions du design publié, rollback et
 * dépublication. L'API/auth/base/automation restent live.
 */
export default function PublicationPanel({ projectId }: { projectId: string }) {
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const call = async <T,>(url: string, init?: RequestInit): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(url, {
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

  const refresh = useCallback(async () => {
    try {
      const data = await call<{ deployments: Deployment[] }>(
        `/api/studio/deployments/${projectId}`,
      );
      setDeployments(data.deployments);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load");
    }
    setLoadedFor(projectId);
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const publish = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await call(`/api/studio/deployments/${projectId}`, { method: "POST" });
      await refresh();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Publish failed");
    } finally {
      setBusy(false);
    }
  };

  const rollback = async (deploymentId: string) => {
    if (busy) return;
    if (!window.confirm("Make this version the published one again?")) return;
    setBusy(true);
    setError(null);
    try {
      await call(
        `/api/studio/deployments/${projectId}/${deploymentId}/rollback`,
        { method: "POST" },
      );
      await refresh();
    } catch (rollbackError) {
      setError(
        rollbackError instanceof Error ? rollbackError.message : "Rollback failed",
      );
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    if (busy) return;
    if (!window.confirm("Unpublish the app? The URL will stop working.")) return;
    setBusy(true);
    setError(null);
    try {
      await call(`/api/studio/deployments/${projectId}/unpublish`, {
        method: "POST",
      });
      await refresh();
    } catch (unpublishError) {
      setError(
        unpublishError instanceof Error
          ? unpublishError.message
          : "Unpublish failed",
      );
    } finally {
      setBusy(false);
    }
  };

  if (loadedFor !== projectId) {
    return (
      <section className="pub-panel">
        <p className="pub-muted">Loading publication…</p>
      </section>
    );
  }

  const active = deployments.find((deployment) => deployment.status === "published");

  return (
    <section className="pub-panel" aria-label="Publication">
      <div className="pub-head">
        <div>
          <p className="hub-eyebrow">Publication · full-stack</p>
          <h2>
            {active ? (
              <>
                Published <span className="pub-version">v{active.version}</span>
              </>
            ) : (
              "Not published yet"
            )}
          </h2>
          <p className="pub-muted">
            The design is frozen per version; data, API, auth and automations
            stay live on the same origin.
          </p>
        </div>
        <div className="pub-actions">
          <button
            type="button"
            className="hub-open"
            onClick={() => void publish()}
            disabled={busy}
          >
            {busy ? "Working…" : active ? "Publish new version" : "Publish"}
          </button>
          {active && (
            <>
              <a className="pub-link" href={active.url} target="_blank" rel="noreferrer">
                Open ↗
              </a>
              <button
                type="button"
                className="pub-danger"
                onClick={() => void unpublish()}
                disabled={busy}
              >
                Unpublish
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p className="db-error" role="alert">
          {error}
        </p>
      )}

      {deployments.length > 0 ? (
        <ul className="pub-list">
          {deployments.map((deployment) => (
            <li key={deployment.id}>
              <span
                className={`pub-status pub-status-${deployment.status}`}
              >
                {deployment.status}
              </span>
              <strong>v{deployment.version}</strong>
              <code>{deployment.url}</code>
              <span className="pub-muted">
                {new Date(deployment.createdAt).toLocaleString()}
              </span>
              {deployment.status !== "published" && (
                <button
                  type="button"
                  className="pub-link"
                  onClick={() => void rollback(deployment.id)}
                  disabled={busy}
                >
                  Rollback
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pub-muted">
          No deployment yet. Publish to get a public URL (/p/&lt;slug&gt;/).
        </p>
      )}
    </section>
  );
}
