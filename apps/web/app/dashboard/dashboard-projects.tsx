"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createStarterProject } from "@spacecraft/components";

export type DashboardProject = {
  id: string;
  name: string;
  orgId?: string;
  updatedAt: string;
};

export default function DashboardProjects({
  initialProjects,
  organizations,
}: {
  initialProjects: DashboardProject[];
  organizations: { id: string; name: string }[];
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [workspace, setWorkspace] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const refresh = async () => {
    const response = await fetch("/api/projects");
    if (response.ok) {
      const data = (await response.json()) as { projects: DashboardProject[] };
      setProjects(data.projects);
    }
  };

  const createProject = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const project = createStarterProject();
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: project.id,
          name: project.name,
          document: project,
          orgId: workspace || undefined,
        }),
      });
      if (!response.ok) {
        const data = (await response.json()) as { message?: string };
        throw new Error(data.message ?? "create failed");
      }
      router.push(`/studio?project=${project.id}`);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Could not create the project.",
      );
      setBusy(false);
    }
  };

  const deleteProject = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    await fetch(`/api/projects/${id}`, { method: "DELETE" });
    await refresh();
  };

  return (
    <div>
      <div className="dash-toolbar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={createProject}
          disabled={busy}
        >
          {busy ? "Creating…" : "+ Create website"}
        </button>
        {organizations.length > 0 && (
          <select
            className="dash-workspace-select"
            value={workspace}
            onChange={(event) => setWorkspace(event.target.value)}
            aria-label="Workspace"
          >
            <option value="">Personal workspace</option>
            {organizations.map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
          </select>
        )}
        <Link className="btn btn-ghost" href="/studio">
          Open studio
        </Link>
      </div>
      {error && <p className="dash-error">{error}</p>}

      {projects.length ? (
        <ul className="dash-projects">
          {projects.map((project) => (
            <li className="dash-project" key={project.id}>
              <div className="dash-project-main">
                <p className="dash-project-name">
                  {project.name}
                  {project.orgId && (
                    <span className="dash-org-badge">
                      {organizations.find((org) => org.id === project.orgId)
                        ?.name ?? "Workspace"}
                    </span>
                  )}
                </p>
                <p className="dash-project-date">
                  Updated {new Date(project.updatedAt).toLocaleString()}
                </p>
              </div>
              <div className="dash-project-actions">
                <Link
                  className="btn btn-dark btn-sm"
                  href={`/studio?project=${project.id}`}
                >
                  Open
                </Link>
                <button
                  type="button"
                  className="dash-delete"
                  onClick={() => deleteProject(project.id, project.name)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-empty">
          No projects yet. Create your first website to get started.
        </p>
      )}
    </div>
  );
}
