"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PublicationPanel from "./publication-panel";

type ProjectOption = { id: string; name: string; updatedAt: string };

type Studio = {
  id: "design" | "database" | "backend" | "automation";
  name: string;
  glyph: string;
  description: string;
  available: boolean;
};

const STUDIOS: Studio[] = [
  {
    id: "design",
    name: "Design Studio",
    glyph: "◧",
    description:
      "Build the site visually: sections, styles, responsive, animations and export.",
    available: true,
  },
  {
    id: "database",
    name: "Database Studio",
    glyph: "▤",
    description:
      "Tables, records, relations (interactive ERD), SQL console and migrations.",
    available: true,
  },
  {
    id: "backend",
    name: "Backend Studio",
    glyph: "⌁",
    description:
      "API routes, sandboxed functions, app authentication, middleware and docs.",
    available: true,
  },
  {
    id: "automation",
    name: "Automation Studio",
    glyph: "⟳",
    description:
      "Workflows triggered by events, schedules or manually, with conditions, actions, retries and run logs.",
    available: true,
  },
];

/**
 * Hub des studios : un projet partagé, quatre environnements.
 * L'utilisateur choisit un projet existant (ou colle un identifiant)
 * puis entre dans le studio voulu.
 */
export default function StudioHub({
  user,
  projects,
}: {
  user: string;
  projects: ProjectOption[];
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(projects[0]?.id ?? "");
  const [manualId, setManualId] = useState("");
  const [filter, setFilter] = useState("");

  const effectiveId = manualId.trim() || selectedId;
  const visibleProjects = projects.filter((project) =>
    `${project.name} ${project.id}`.toLowerCase().includes(filter.toLowerCase()),
  );

  const open = (studio: Studio) => {
    if (!studio.available || !effectiveId) return;
    if (studio.id === "design") {
      router.push(`/studio/design?project=${encodeURIComponent(effectiveId)}`);
      return;
    }
    router.push(`/studio/${studio.id}/${encodeURIComponent(effectiveId)}`);
  };

  const selectedProject = projects.find((project) => project.id === effectiveId);

  return (
    <div className="hub">
      <header className="hub-header">
        <Link className="hub-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <span className="hub-crumb">Studios · {user}</span>
        <nav className="hub-nav">
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/marketplace">Marketplace</Link>
        </nav>
      </header>

      <main className="hub-body">
        <div className="hub-intro">
          <p className="hub-eyebrow">One project · four studios</p>
          <h1>
            Where do you want to <span>build</span>?
          </h1>
          <p className="hub-sub">
            Choose a project, then enter a studio. Everything shares the same
            project id - design, data, API and automation stay in sync.
          </p>
        </div>

        <section className="hub-project-picker" aria-label="Project">
          <div className="hub-picker-row">
            <label className="hub-field">
              <span>Your projects</span>
              <select
                className="hub-input"
                value={selectedId}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  setManualId("");
                }}
              >
                {!projects.length && <option value="">No project yet</option>}
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name} · {project.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="hub-field">
              <span>…or paste a project id</span>
              <input
                className="hub-input"
                placeholder="prj_xxxxxxxx"
                value={manualId}
                onChange={(event) => setManualId(event.target.value)}
              />
            </label>
          </div>
          <p className="hub-selected">
            {effectiveId ? (
              <>
                Opening in <strong>{selectedProject?.name ?? effectiveId}</strong>{" "}
                <code>{effectiveId}</code>{" "}
                <Link className="hub-app-link" href={`/app/${effectiveId}`}>
                  Open the live app ↗
                </Link>
              </>
            ) : (
              <>
                No project selected -{" "}
                <Link href="/dashboard">create one in the dashboard</Link>.
              </>
            )}
          </p>
          {projects.length > 6 && (
            <input
              className="hub-input"
              placeholder="Filter projects…"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          )}
          {filter && (
            <ul className="hub-filter-results">
              {visibleProjects.slice(0, 8).map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(project.id);
                      setManualId("");
                    }}
                  >
                    {project.name} <code>{project.id}</code>
                  </button>
                </li>
              ))}
              {!visibleProjects.length && <li>Aucun projet ne correspond.</li>}
            </ul>
          )}
        </section>

        <section className="hub-grid" aria-label="Studios">
          {STUDIOS.map((studio) => (
            <article
              key={studio.id}
              className={`hub-card${studio.available ? "" : " hub-card-soon"}`}
            >
              <span className="hub-glyph" aria-hidden="true">
                {studio.glyph}
              </span>
              <h2>{studio.name}</h2>
              <p>{studio.description}</p>
              <button
                type="button"
                className="hub-open"
                disabled={!studio.available || !effectiveId}
                onClick={() => open(studio)}
              >
                {studio.available
                  ? effectiveId
                    ? "Enter studio →"
                    : "Pick a project first"
                  : "Coming soon"}
              </button>
            </article>
          ))}
        </section>

        {effectiveId && <PublicationPanel projectId={effectiveId} />}
      </main>
    </div>
  );
}
