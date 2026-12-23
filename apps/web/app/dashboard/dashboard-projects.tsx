"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createStarterProject } from "@spacecraft/components";
import SiteThumb from "../components/site-thumb";

export type DashboardProject = {
  id: string;
  name: string;
  orgId?: string;
  updatedAt: string;
  /** Aperçu réel de la première page (HTML rendu). */
  previewHtml?: string;
};

const GRADIENTS = [
  "linear-gradient(135deg, #F42902, #FF8A5C)",
  "linear-gradient(135deg, #111114, #F42902)",
  "linear-gradient(135deg, #C6FB00, #111114)",
  "linear-gradient(135deg, #F42902, #C6FB00)",
  "linear-gradient(135deg, #6B6B76, #111114)",
];

function gradientFor(id: string): string {
  let hash = 0;
  for (const char of id) hash += char.charCodeAt(0);
  return GRADIENTS[hash % GRADIENTS.length];
}

function initials(name: string): string {
  return name.slice(0, 2).toUpperCase();
}

export default function DashboardProjects({
  initialProjects,
  organizations,
}: {
  initialProjects: DashboardProject[];
  organizations: { id: string; name: string }[];
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [workspace, setWorkspace] = useState("");
  const [filterWorkspace, setFilterWorkspace] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"updated" | "name">("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [busy, setBusy] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<DashboardProject | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameWorkspace, setRenameWorkspace] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DashboardProject | null>(null);
  const router = useRouter();

  const refreshPreview = async (id: string) => {
    if (previewBusyId) return; // protège du double clic
    setPreviewBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${id}/preview`, {
        method: "POST",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Could not refresh the preview.");
      }
      router.refresh();
    } catch (previewError) {
      setError(
        previewError instanceof Error
          ? previewError.message
          : "Could not refresh the preview.",
      );
    } finally {
      setPreviewBusyId(null);
    }
  };

  const duplicateProject = async (id: string) => {
    try {
      const response = await fetch(`/api/projects/${id}/duplicate`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        project?: DashboardProject;
        message?: string;
      };
      if (!response.ok || !data.project) {
        throw new Error(data.message ?? "duplicate failed");
      }
      setProjects((list) => [data.project as DashboardProject, ...list]);
    } catch (duplicateError) {
      setError(
        duplicateError instanceof Error
          ? duplicateError.message
          : "Could not duplicate the project.",
      );
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((project) => {
      if (q && !project.name.toLowerCase().includes(q)) return false;
      if (filterWorkspace !== "all") {
        const target =
          filterWorkspace === "personal" ? undefined : filterWorkspace;
        if ((project.orgId ?? undefined) !== target) return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : b.updatedAt.localeCompare(a.updatedAt),
    );
  }, [projects, search, sort, filterWorkspace]);

  const createProject = async (workspaceOverride?: string) => {
    if (busy) return;
    const targetWorkspace = workspaceOverride ?? workspace;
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
          orgId: targetWorkspace || undefined,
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

  const confirmRename = async () => {
    if (!renameTarget || dialogBusy) return;
    const name = renameValue.trim();
    if (!name) {
      setError("Project name cannot be empty.");
      return;
    }
    const nextOrgId = renameWorkspace || null;
    const orgChanged = nextOrgId !== (renameTarget.orgId ?? null);
    setDialogBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${renameTarget.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          ...(orgChanged ? { orgId: nextOrgId } : {}),
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Could not update the project.");
      }
      setProjects((list) =>
        list.map((project) =>
          project.id === renameTarget.id
            ? { ...project, name, orgId: nextOrgId ?? undefined }
            : project,
        ),
      );
      setRenameTarget(null);
    } catch (renameError) {
      // La boîte de dialogue reste ouverte pour corriger.
      setError(
        renameError instanceof Error
          ? renameError.message
          : "Could not update the project.",
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || dialogBusy) return;
    setDialogBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as {
        deleted?: boolean;
        error?: string;
      } | null;
      // 200 ne suffit pas : le serveur peut répondre { deleted: false }.
      if (!response.ok || data?.deleted !== true) {
        throw new Error(data?.error ?? "Could not delete the project.");
      }
      setProjects((list) => list.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete the project.",
      );
    } finally {
      setDialogBusy(false);
    }
  };

  return (
    <div>
      <div className="dash-toolbar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => createProject()}
          disabled={busy}
        >
          {busy ? "Creating…" : "+ Create website"}
        </button>
        {organizations.length > 0 && (
          <label className="dash-create-workspace">
            Create in
            <select
              className="dash-workspace-select"
              value={workspace}
              onChange={(event) => setWorkspace(event.target.value)}
            >
              <option value="">Personal</option>
              {organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <input
          className="dash-search"
          type="search"
          placeholder="Search projects…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className="dash-workspace-select"
          value={sort}
          onChange={(event) => setSort(event.target.value as "updated" | "name")}
          aria-label="Sort projects"
        >
          <option value="updated">Last updated</option>
          <option value="name">Name</option>
        </select>
        <div className="dash-view-toggle" role="group" aria-label="View">
          <button
            type="button"
            className={view === "grid" ? "dash-view-btn dash-view-btn-active" : "dash-view-btn"}
            onClick={() => setView("grid")}
            title="Grid view"
          >
            ▦
          </button>
          <button
            type="button"
            className={view === "list" ? "dash-view-btn dash-view-btn-active" : "dash-view-btn"}
            onClick={() => setView("list")}
            title="List view"
          >
            ☰
          </button>
        </div>
        <Link className="btn btn-ghost" href="/studio">
          Open studio
        </Link>
      </div>
      {error && <p className="dash-error">{error}</p>}

      {organizations.length > 0 && (
        <div className="dash-filter-row">
          {[
            { id: "all", name: "All" },
            { id: "personal", name: "Personal" },
            ...organizations,
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`dash-filter-chip${filterWorkspace === item.id ? " dash-filter-chip-active" : ""}`}
              onClick={() => setFilterWorkspace(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}

      {visible.length ? (
        <ul className={`dash-projects${view === "list" ? " dash-projects-list" : ""}`}>
          {visible.map((project) => (
            <li className="dash-project" key={project.id}>
              <div className="dash-project-thumb">
                {project.previewHtml ? (
                  <SiteThumb
                    html={project.previewHtml}
                    title={project.name}
                  />
                ) : (
                  <span
                    className="dash-project-thumb-fallback"
                    style={{ background: gradientFor(project.id) }}
                  >
                    {initials(project.name)}
                  </span>
                )}
                {project.orgId && (
                  <em className="dash-org-badge">
                    {organizations.find((org) => org.id === project.orgId)
                      ?.name ?? "Workspace"}
                  </em>
                )}
              </div>
              <div className="dash-project-main">
                <p className="dash-project-name">{project.name}</p>
                <p className="dash-project-date">
                  Updated {new Date(project.updatedAt).toLocaleString()}
                </p>
              </div>
              <div className="dash-project-actions">
                <Link
                  className="btn btn-dark btn-sm"
                  href={`/studio/design?project=${project.id}`}
                >
                  Open
                </Link>
                <Link
                  className="dash-link-btn"
                  href={`/studio/database/${project.id}`}
                  title="Open Database Studio"
                >
                  Database
                </Link>
                <button
                  type="button"
                  className="dash-link-btn"
                  title="Regenerate the preview"
                  disabled={previewBusyId !== null}
                  onClick={() => refreshPreview(project.id)}
                >
                  {previewBusyId === project.id ? "…" : "⟳"}
                </button>
                <button
                  type="button"
                  className="dash-link-btn"
                  onClick={() => duplicateProject(project.id)}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  className="dash-link-btn"
                  onClick={() => {
                    setRenameTarget(project);
                    setRenameValue(project.name);
                    setRenameWorkspace(project.orgId ?? "");
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="dash-delete"
                  onClick={() => setDeleteTarget(project)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="dash-empty">
          <p>
            {projects.length
              ? "No project matches your filters."
              : "No projects yet. Create your first website to get started."}
          </p>
          {filterWorkspace !== "all" && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={() =>
                createProject(filterWorkspace === "personal" ? "" : filterWorkspace)
              }
            >
              Create in{" "}
              {filterWorkspace === "personal"
                ? "Personal"
                : (organizations.find((org) => org.id === filterWorkspace)
                    ?.name ?? "this workspace")}
            </button>
          )}
        </div>
      )}

      {renameTarget && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={() => setRenameTarget(null)}
        >
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Rename project"
            onClick={(event) => event.stopPropagation()}
          >
            <h3>Edit project</h3>
            <input
              className="dialog-input"
              value={renameValue}
              maxLength={60}
              autoFocus
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void confirmRename();
                if (event.key === "Escape") setRenameTarget(null);
              }}
            />
            <select
              className="dialog-input"
              value={renameWorkspace}
              onChange={(event) => setRenameWorkspace(event.target.value)}
              aria-label="Workspace"
            >
              <option value="">Personal workspace</option>
              {organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
            {error && <p className="dialog-error">{error}</p>}
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setRenameTarget(null)}
                disabled={dialogBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={confirmRename}
                disabled={dialogBusy}
              >
                {dialogBusy ? "Saving…" : "Rename"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Delete project"
            onClick={(event) => event.stopPropagation()}
          >
            <h3>Delete “{deleteTarget.name}”?</h3>
            <p className="dialog-text">
              This permanently removes the project and its content.
            </p>
            {error && <p className="dialog-error">{error}</p>}
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDeleteTarget(null)}
                disabled={dialogBusy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={confirmDelete}
                disabled={dialogBusy}
              >
                {dialogBusy ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
