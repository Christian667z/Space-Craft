import { exportSite } from "@spacecraft/components";
import { projectSchema, slugify, type Project } from "@spacecraft/studio-core";
import { getDb } from "./db";
import {
  canWriteProject,
  getProject,
  recordPublishedSite,
} from "./projects";
import { StudioError } from "./studio-database";

/**
 * Publication full-stack : un déploiement est un SNAPSHOT du design,
 * servi publiquement sur /p/<slug>. L'API, l'authentification, la base et
 * les automations du projet restent live sous la même origine.
 * Versions conservées, rollback et dépublication compris.
 */

export type DeploymentStatus = "published" | "archived";

export type Deployment = {
  id: string;
  projectId: string;
  slug: string;
  version: number;
  status: DeploymentStatus;
  url: string;
  publishedBy: string;
  createdAt: string;
};

type DeploymentRow = {
  id: string;
  project_id: string;
  slug: string;
  version: number;
  status: DeploymentStatus;
  document: string;
  url: string;
  published_by: string;
  created_at: string;
};

export function appUrl(slug: string): string {
  return `/p/${slug}/`;
}

function rowToDeployment(row: Omit<DeploymentRow, "document">): Deployment {
  return {
    id: row.id,
    projectId: row.project_id,
    slug: row.slug,
    version: Number(row.version),
    status: row.status,
    url: row.url,
    publishedBy: row.published_by,
    createdAt: row.created_at,
  };
}

function newId(): string {
  return `dep_${Math.random().toString(36).slice(2, 10)}`;
}

async function requireWrite(owner: string, projectId: string) {
  const project = await getProject(owner, projectId);
  if (!project) throw new StudioError("Project not found", "not_found");
  if (!(await canWriteProject(owner, project))) {
    throw new StudioError(
      "You do not have edit rights on this project",
      "forbidden",
    );
  }
  return project;
}

function slugFor(projectId: string, name: string): string {
  return `${slugify(name)}-${projectId.slice(-4)}`;
}

/** Publie la version courante du design (snapshot immuable). */
export async function publishDeployment(
  owner: string,
  projectId: string,
): Promise<Deployment> {
  const project = await requireWrite(owner, projectId);
  const parsed = projectSchema.safeParse(project.document);
  if (!parsed.success) {
    throw new StudioError("Invalid project document", "invalid");
  }
  const db = await getDb();
  const slug = slugFor(projectId, project.name);
  const max = await db.get<{ version: number | null }>(
    "SELECT MAX(version) AS version FROM deployments WHERE project_id = ?",
    [projectId],
  );
  const version = Number(max?.version ?? 0) + 1;
  const now = new Date().toISOString();
  const id = newId();
  const url = appUrl(slug);
  await db.transaction(async (tx) => {
    await tx.run(
      "UPDATE deployments SET status = 'archived' WHERE slug = ? AND status = 'published'",
      [slug],
    );
    await tx.run(
      `INSERT INTO deployments (id, project_id, slug, version, status, document, url, published_by, created_at)
       VALUES (?, ?, ?, ?, 'published', ?, ?, ?, ?)`,
      [
        id,
        projectId,
        slug,
        version,
        JSON.stringify(parsed.data),
        url,
        owner,
        now,
      ],
    );
  });
  await recordPublishedSite(owner, projectId, slug, url);
  const row = await db.get<DeploymentRow>("SELECT * FROM deployments WHERE id = ?", [
    id,
  ]);
  if (!row) throw new StudioError("Deployment not found", "not_found");
  return rowToDeployment(row);
}

export async function listDeployments(
  owner: string,
  projectId: string,
): Promise<Deployment[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<DeploymentRow>(
    "SELECT * FROM deployments WHERE project_id = ? ORDER BY version DESC",
    [projectId],
  );
  return rows.map(rowToDeployment);
}

/** Réactive une ancienne version (elle redevient la version publiée). */
export async function rollbackDeployment(
  owner: string,
  projectId: string,
  deploymentId: string,
): Promise<Deployment> {
  const project = await requireWrite(owner, projectId);
  const db = await getDb();
  const target = await db.get<DeploymentRow>(
    "SELECT * FROM deployments WHERE id = ? AND project_id = ?",
    [deploymentId, projectId],
  );
  if (!target) throw new StudioError("Deployment not found", "not_found");
  await db.transaction(async (tx) => {
    await tx.run(
      "UPDATE deployments SET status = 'archived' WHERE slug = ? AND status = 'published'",
      [target.slug],
    );
    await tx.run(
      "UPDATE deployments SET status = 'published' WHERE id = ?",
      [deploymentId],
    );
  });
  await recordPublishedSite(owner, projectId, target.slug, target.url);
  return rowToDeployment({ ...target, status: "published" });
}

/** Dépublication : plus aucune version active pour le projet. */
export async function unpublishProject(
  owner: string,
  projectId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const active = await db.all<{ slug: string }>(
    "SELECT DISTINCT slug FROM deployments WHERE project_id = ? AND status = 'published'",
    [projectId],
  );
  if (!active.length) return false;
  await db.transaction(async (tx) => {
    await tx.run(
      "UPDATE deployments SET status = 'archived' WHERE project_id = ? AND status = 'published'",
      [projectId],
    );
    for (const row of active) {
      await tx.run(
        "DELETE FROM published_sites WHERE slug = ? AND project_id = ?",
        [row.slug, projectId],
      );
    }
  });
  return true;
}

/** Version publiée d'un slug (accès public, sans session). */
export async function getActiveDeployment(
  slug: string,
): Promise<
  | { deployment: Deployment; document: unknown; projectId: string }
  | undefined
> {
  const db = await getDb();
  const row = await db.get<DeploymentRow>(
    "SELECT * FROM deployments WHERE slug = ? AND status = 'published' ORDER BY version DESC LIMIT 1",
    [slug],
  );
  if (!row) return undefined;
  let document: unknown;
  try {
    document = JSON.parse(row.document);
  } catch {
    return undefined;
  }
  return {
    deployment: rowToDeployment(row),
    document,
    projectId: row.project_id,
  };
}

/**
 * Fichiers du site publié, générés depuis le snapshot.
 * L'API reste celle du projet live, sur la même origine.
 */
export function publishedFiles(
  document: unknown,
  projectId: string,
): Record<string, string> | undefined {
  const parsed = projectSchema.safeParse(document);
  if (!parsed.success) return undefined;
  const project = parsed.data as unknown as Project;
  if (!project.settings.apiBaseUrl?.trim()) {
    project.settings.apiBaseUrl = `/api/app/${projectId}`;
  }
  return exportSite(project);
}
