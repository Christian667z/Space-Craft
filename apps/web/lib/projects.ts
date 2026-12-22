import { getDb } from "./db";

/**
 * Persistance des projets et des sites publiés.
 * Un projet appartient soit à un utilisateur, soit à une organisation
 * (partagé entre ses membres).
 */
export type PreviewStatus = "ready" | "failed";

export type StoredProject = {
  id: string;
  owner: string;
  orgId?: string;
  name: string;
  document: unknown;
  /** Miniature HTML de la première page, générée à la sauvegarde. */
  previewHtml?: string;
  /** ready = miniature valide ; failed = à régénérer (jamais affichée comme valide). */
  previewStatus?: PreviewStatus;
  /** Horodatage de la génération de la miniature affichée. */
  previewAt?: string;
  /** Nombre de tentatives de génération (backoff). */
  previewAttempts: number;
  previewLastAttemptAt?: string;
  createdAt: string;
  updatedAt: string;
};

/** Erreur de droits (403) levée par les opérations d'écriture sur un projet. */
export class ProjectPermissionError extends Error {
  constructor(message = "You do not have permission to edit this project") {
    super(message);
    this.name = "ProjectPermissionError";
  }
}

export type ProjectSummary = {
  id: string;
  name: string;
  orgId?: string;
  createdAt: string;
  updatedAt: string;
};

export type PublishedSite = {
  slug: string;
  projectId: string;
  url: string;
  publishedAt: string;
};

type ProjectRow = {
  id: string;
  owner: string;
  org_id: string | null;
  name: string;
  document: string;
  preview_html: string | null;
  preview_status: string | null;
  preview_at: string | null;
  preview_attempts: number | null;
  preview_last_attempt_at: string | null;
  created_at: string;
  updated_at: string;
};

type SiteRow = {
  slug: string;
  project_id: string;
  url: string;
  published_at: string;
};

function rowToProject(row: ProjectRow): StoredProject {
  return {
    id: row.id,
    owner: row.owner,
    orgId: row.org_id ?? undefined,
    name: row.name,
    document: JSON.parse(row.document) as unknown,
    previewHtml: row.preview_html ?? undefined,
    previewStatus:
      row.preview_status === "ready" || row.preview_status === "failed"
        ? row.preview_status
        : undefined,
    previewAt: row.preview_at ?? undefined,
    previewAttempts: Number(row.preview_attempts ?? 0),
    previewLastAttemptAt: row.preview_last_attempt_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function summary(project: StoredProject): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    orgId: project.orgId,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

/** ACCÈS : propriétaire ou membre de l'organisation du projet. */
export async function listProjects(owner: string): Promise<StoredProject[]> {
  const db = await getDb();
  const rows = await db.all<ProjectRow>(
    `SELECT * FROM projects
     WHERE owner = ?
        OR org_id IN (SELECT org_id FROM organization_members WHERE member = ?)
     ORDER BY updated_at DESC`,
    [owner, owner],
  );
  return rows.map(rowToProject);
}

export async function getProject(
  owner: string,
  id: string,
): Promise<StoredProject | undefined> {
  const db = await getDb();
  const row = await db.get<ProjectRow>(
    `SELECT * FROM projects
     WHERE id = ?
       AND (owner = ?
         OR org_id IN (SELECT org_id FROM organization_members WHERE member = ?))`,
    [id, owner, owner],
  );
  return row ? rowToProject(row) : undefined;
}

/**
 * Droits d'ÉCRITURE sur un projet : propriétaire, ou owner/admin de son
 * organisation. Un membre simple peut seulement consulter.
 */
export async function canWriteProject(
  owner: string,
  project: Pick<StoredProject, "owner" | "orgId">,
): Promise<boolean> {
  if (project.owner === owner) return true;
  if (!project.orgId) return false;
  const db = await getDb();
  const membership = await db.get<{ role: string }>(
    "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
    [project.orgId, owner],
  );
  return membership?.role === "owner" || membership?.role === "admin";
}

/** Lecture interne par identifiant (runtime applicatif, jobs). */
export async function getProjectById(id: string): Promise<
  | {
      id: string;
      owner: string;
      orgId?: string;
      name: string;
    }
  | undefined
> {
  const db = await getDb();
  const row = await db.get<{
    id: string;
    owner: string;
    org_id: string | null;
    name: string;
  }>("SELECT id, owner, org_id, name FROM projects WHERE id = ?", [id]);
  if (!row) return undefined;
  return {
    id: row.id,
    owner: row.owner,
    orgId: row.org_id ?? undefined,
    name: row.name,
  };
}

export async function countOwnedProjects(owner: string): Promise<number> {
  const db = await getDb();
  const row = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM projects WHERE owner = ?",
    [owner],
  );
  return Number(row?.n ?? 0);
}

export async function countOrgProjects(orgId: string): Promise<number> {
  const db = await getDb();
  const row = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM projects WHERE org_id = ?",
    [orgId],
  );
  return Number(row?.n ?? 0);
}

export async function upsertProject(
  owner: string,
  input: {
    id: string;
    name: string;
    document: unknown;
    orgId?: string;
    previewHtml?: string;
  },
): Promise<StoredProject> {
  const db = await getDb();
  const now = new Date().toISOString();
  // L'existence est vérifiée uniquement parmi les projets ACCESSIBLES à l'utilisateur :
  // impossible de modifier le projet d'un autre compte.
  const existing = await db.get<{ id: string; owner: string; org_id: string | null }>(
    `SELECT id, owner, org_id FROM projects
     WHERE id = ?
       AND (owner = ?
         OR org_id IN (SELECT org_id FROM organization_members WHERE member = ?))`,
    [input.id, owner, owner],
  );
  if (existing) {
    // Rôles d'édition : propriétaire, ou owner/admin de l'organisation.
    // Un membre simple peut consulter un projet partagé mais pas le modifier.
    let writable = existing.owner === owner;
    if (!writable && existing.org_id) {
      const membership = await db.get<{ role: string }>(
        "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
        [existing.org_id, owner],
      );
      writable = membership?.role === "owner" || membership?.role === "admin";
    }
    if (!writable) throw new ProjectPermissionError();

    // La miniature est TOUJOURS remplacée quand le document est sauvegardé :
    // une ancienne miniature ne doit jamais être affichée comme actuelle.
    await db.run(
      "UPDATE projects SET name = ?, document = ?, preview_html = ?, preview_status = ?, preview_at = ?, updated_at = ? WHERE id = ?",
      [
        input.name,
        JSON.stringify(input.document),
        input.previewHtml ?? null,
        input.previewHtml ? "ready" : "failed",
        input.previewHtml ? now : null,
        now,
        input.id,
      ],
    );
  } else {
    const conflict = await db.get<{ id: string }>(
      "SELECT id FROM projects WHERE id = ?",
      [input.id],
    );
    if (conflict) {
      throw new Error(
        `Project id "${input.id}" is already used by another account.`,
      );
    }
    await db.run(
      "INSERT INTO projects (id, owner, org_id, name, document, preview_html, preview_status, preview_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        input.id,
        owner,
        input.orgId ?? null,
        input.name,
        JSON.stringify(input.document),
        input.previewHtml ?? null,
        input.previewHtml ? "ready" : "failed",
        input.previewHtml ? now : null,
        now,
        now,
      ],
    );
  }
  const stored = await getProject(owner, input.id);
  if (!stored) throw new Error("Project not found after upsert");
  return stored;
}

/**
 * SUPPRESSION : propriétaire, ou owner/admin de l'organisation du projet.
 */
export async function deleteProject(
  owner: string,
  id: string,
): Promise<boolean> {
  const db = await getDb();
  const row = await db.get<{ owner: string; org_id: string | null }>(
    "SELECT owner, org_id FROM projects WHERE id = ?",
    [id],
  );
  if (!row) return false;

  let allowed = row.owner === owner;
  if (!allowed && row.org_id) {
    const membership = await db.get<{ role: string }>(
      "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
      [row.org_id, owner],
    );
    allowed = membership?.role === "owner" || membership?.role === "admin";
  }
  if (!allowed) return false;

  const result = await db.run("DELETE FROM projects WHERE id = ?", [id]);
  return result.changes > 0;
}

/**
 * Met à jour le nom et/ou l'espace de travail (organisation) d'un projet.
 * Déplacer un projet exige des droits sur l'espace d'ORIGINE et d'ARRIVÉE.
 */
export async function updateProjectMeta(
  owner: string,
  id: string,
  patch: { name?: string; orgId?: string | null },
): Promise<StoredProject | undefined> {
  const db = await getDb();
  const stored = await getProject(owner, id);
  if (!stored) return undefined;
  const name = patch.name?.trim() || stored.name;
  const now = new Date().toISOString();

  // Droits d'écriture : propriétaire, ou owner/admin de l'organisation du projet.
  let writable = stored.owner === owner;
  if (!writable && stored.orgId) {
    const sourceRole = await db.get<{ role: string }>(
      "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
      [stored.orgId, owner],
    );
    writable = sourceRole?.role === "owner" || sourceRole?.role === "admin";
  }
  if (!writable) return undefined;

  if (patch.orgId === undefined) {
    await db.run("UPDATE projects SET name = ?, updated_at = ? WHERE id = ?", [
      name,
      now,
      id,
    ]);
    return getProject(owner, id);
  }

  // Déplacement : il faut aussi être membre de l'espace d'arrivée.
  if (patch.orgId !== null) {
    const destination = await db.get(
      "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
      [patch.orgId, owner],
    );
    if (!destination) return undefined;
  }

  await db.run(
    "UPDATE projects SET name = ?, org_id = ?, updated_at = ? WHERE id = ?",
    [name, patch.orgId, now, id],
  );
  return getProject(owner, id);
}

export async function recordPublishedSite(
  owner: string,
  projectId: string,
  slug: string,
  url: string,
): Promise<void> {
  const db = await getDb();
  await db.run(
    `INSERT INTO published_sites (slug, project_id, owner, url, published_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(slug) DO UPDATE SET
       project_id = excluded.project_id,
       owner = excluded.owner,
       url = excluded.url,
       published_at = excluded.published_at`,
    [slug, projectId, owner, url, new Date().toISOString()],
  );
}

export async function listPublishedSites(
  owner: string,
): Promise<PublishedSite[]> {
  const db = await getDb();
  const rows = await db.all<SiteRow>(
    `SELECT slug, project_id, url, published_at FROM published_sites
     WHERE owner = ?
        OR project_id IN (SELECT id FROM projects WHERE org_id IN (SELECT org_id FROM organization_members WHERE member = ?))
     ORDER BY published_at DESC`,
    [owner, owner],
  );
  return rows.map((row) => ({
    slug: row.slug,
    projectId: row.project_id,
    url: row.url,
    publishedAt: row.published_at,
  }));
}
