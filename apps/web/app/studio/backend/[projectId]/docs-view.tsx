"use client";

import type { ProjectDocs } from "@/lib/studio-docs";

/**
 * Documentation générée des endpoints : routes CRUD, fonctions, auth,
 * rôles et middleware. Export OpenAPI 3.1 disponible.
 */
export default function DocsView({
  projectId,
  docs,
}: {
  projectId: string;
  docs: ProjectDocs;
}) {
  const groups: Array<{ kind: "crud" | "function" | "auth"; title: string }> = [
    { kind: "crud", title: "Data endpoints" },
    { kind: "function", title: "Functions" },
    { kind: "auth", title: "Authentication" },
  ];

  return (
    <div className="bk-advanced-main">
      <div className="bk-docs-head">
        <div>
          <p className="db-section-label">API documentation</p>
          <p className="db-erd-hint">
            {docs.endpoints.length} endpoint(s) · base URL{" "}
            <code>/api/app/{projectId}</code>
          </p>
        </div>
        <a
          className="db-btn"
          href={`/api/studio/backend/${projectId}/openapi`}
          target="_blank"
          rel="noreferrer"
        >
          OpenAPI 3.1 JSON ↗
        </a>
      </div>

      <section className="bk-docs-meta">
        <p>
          <strong>Roles:</strong>{" "}
          {docs.roles.length ? docs.roles.join(", ") : "none yet"}
        </p>
        <p>
          <strong>Middleware:</strong>{" "}
          {docs.middleware.length
            ? docs.middleware
                .map((item) => `${item.type}${item.enabled ? "" : " (off)"}`)
                .join(" → ")
            : "none"}
        </p>
        <p>
          <strong>Tables:</strong>{" "}
          {docs.tables.map((table) => table.name).join(", ") || "none"}
        </p>
      </section>

      {groups.map((group) => {
        const endpoints = docs.endpoints.filter(
          (endpoint) => endpoint.kind === group.kind,
        );
        if (!endpoints.length) return null;
        return (
          <section key={group.kind}>
            <p className="db-section-label">{group.title}</p>
            <ul className="bk-doc-list">
              {endpoints.map((endpoint) => (
                <li key={`${endpoint.method}-${endpoint.path}`}>
                  <details>
                    <summary>
                      <em
                        className={`bk-method bk-method-${endpoint.method.toLowerCase()}`}
                      >
                        {endpoint.method}
                      </em>
                      <code>{endpoint.path}</code>
                      <span>{endpoint.summary}</span>
                      {endpoint.requiredRole && (
                        <span className="db-flag">role: {endpoint.requiredRole}</span>
                      )}
                    </summary>
                    <div className="bk-doc-body">
                      <p>
                        <strong>Access:</strong> {endpoint.access}
                      </p>
                      {endpoint.body && (
                        <>
                          <p>
                            <strong>Body</strong>
                          </p>
                          <table className="db-table">
                            <thead>
                              <tr>
                                <th>Field</th>
                                <th>Type</th>
                              </tr>
                            </thead>
                            <tbody>
                              {Object.entries(endpoint.body).map(([key, value]) => (
                                <tr key={key}>
                                  <td>
                                    <code>{key}</code>
                                  </td>
                                  <td>{value}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </>
                      )}
                      <pre className="bk-curl">{endpoint.curl}</pre>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
