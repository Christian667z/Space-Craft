import { getDatabase } from "./db";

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
  const rows = getDatabase()
    .prepare(
      `SELECT * FROM projects
       WHERE owner = ?
          OR org_id IN (SELECT org_id FROM organization_members WHERE member = ?)
       ORDER BY updated_at DESC`,
    )
    .all(owner, owner) as ProjectRow[];
  return rows.map(rowToProject);
}

export async function getProject(
  owner: string,
  id: string,
): Promise<StoredProject | undefined> {
  const row = getDatabase()
    .prepare(
      `SELECT * FROM projects
       WHERE id = ?
         AND (owner = ?
           OR org_id IN (SELECT org_id FROM organization_members WHERE member = ?))`,
    )
    .get(id, owner, owner) as ProjectRow | undefined;
  return row ? rowToProject(row) : undefined;
}

/**
 * Droits d'ÉCRITURE sur un projet : propriétaire, ou owner/admin de son
 * organisation. Un membre simple peut seulement consulter.
 */
export async function canWriteProject(
  owner: string,
  project: StoredProject,
): Promise<boolean> {
  if (project.owner === owner) return true;
  if (!project.orgId) return false;
  const membership = getDatabase()
    .prepare(
      "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
    )
    .get(project.orgId, owner) as { role: string } | undefined;
  return membership?.role === "owner" || membership?.role === "admin";
}

/** Lecture interne par identifiant (runtime applicatif, jobs). */
export function getProjectById(id: string): {
  id: string;
  owner: string;
  orgId?: string;
  name: string;
} | undefined {
  const row = getDatabase()
    .prepare("SELECT id, owner, org_id, name FROM projects WHERE id = ?")
    .get(id) as
    | { id: string; owner: string; org_id: string | null; name: string }
    | undefined;
  if (!row) return undefined;
  return {
    id: row.id,
    owner: row.owner,
    orgId: row.org_id ?? undefined,
    name: row.name,
  };
}

export async function countOwnedProjects(owner: string): Promise<number> {
  const row = getDatabase()
    .prepare("SELECT COUNT(*) AS n FROM projects WHERE owner = ?")
    .get(owner) as { n: number };
  return Number(row.n);
}

export async function countOrgProjects(orgId: string): Promise<number> {
  const row = getDatabase()
    .prepare("SELECT COUNT(*) AS n FROM projects WHERE org_id = ?")
    .get(orgId) as { n: number };
  return Number(row.n);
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
  const database = getDatabase();
  const now = new Date().toISOString();
  // L'existence est vérifiée uniquement parmi les projets ACCESSIBLES à l'utilisateur :
  // impossible de modifier le projet d'un autre compte.
  const existing = database
    .prepare(
      `SELECT id, owner, org_id FROM projects
       WHERE id = ?
         AND (owner = ?
           OR org_id IN (SELECT org_id FROM organization_members WHERE member = ?))`,
    )
    .get(input.id, owner, owner) as
    | { id: string; owner: string; org_id: string | null }
    | undefined;
  if (existing) {
    // Rôles d'édition : propriétaire, ou owner/admin de l'organisation.
    // Un membre simple peut consulter un projet partagé mais pas le modifier.
    let writable = existing.owner === owner;
    if (!writable && existing.org_id) {
      const membership = database
        .prepare(
          "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
        )
        .get(existing.org_id, owner) as { role: string } | undefined;
      writable = membership?.role === "owner" || membership?.role === "admin";
    }
    if (!writable) throw new ProjectPermissionError();

    // La miniature est TOUJOURS remplacée quand le document est sauvegardé :
    // une ancienne miniature ne doit jamais être affichée comme actuelle.
    database
      .prepare(
        "UPDATE projects SET name = ?, document = ?, preview_html = ?, preview_status = ?, preview_at = ?, updated_at = ? WHERE id = ?",
      )
      .run(
        input.name,
        JSON.stringify(input.document),
        input.previewHtml ?? null,
        input.previewHtml ? "ready" : "failed",
        input.previewHtml ? now : null,
        now,
        input.id,
      );
  } else {
    const conflict = database
      .prepare("SELECT id FROM projects WHERE id = ?")
      .get(input.id);
    if (conflict) {
      throw new Error(
        `Project id "${input.id}" is already used by another account.`,
      );
    }
    database
      .prepare(
        "INSERT INTO projects (id, owner, org_id, name, document, preview_html, preview_status, preview_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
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
  const database = getDatabase();
  const row = database
    .prepare("SELECT owner, org_id FROM projects WHERE id = ?")
    .get(id) as { owner: string; org_id: string | null } | undefined;
  if (!row) return false;

  let allowed = row.owner === owner;
  if (!allowed && row.org_id) {
    const membership = database
      .prepare(
        "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
      )
      .get(row.org_id, owner) as { role: string } | undefined;
    allowed = membership?.role === "owner" || membership?.role === "admin";
  }
  if (!allowed) return false;

  const result = database.prepare("DELETE FROM projects WHERE id = ?").run(id);
  return Number(result.changes) > 0;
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
  const database = getDatabase();
  const stored = await getProject(owner, id);
  if (!stored) return undefined;
  const name = patch.name?.trim() || stored.name;
  const now = new Date().toISOString();

  // Droits d'écriture : propriétaire, ou owner/admin de l'organisation du projet.
  let writable = stored.owner === owner;
  if (!writable && stored.orgId) {
    const sourceRole = database
      .prepare(
        "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
      )
      .get(stored.orgId, owner) as { role: string } | undefined;
    writable = sourceRole?.role === "owner" || sourceRole?.role === "admin";
  }
  if (!writable) return undefined;

  if (patch.orgId === undefined) {
    database
      .prepare("UPDATE projects SET name = ?, updated_at = ? WHERE id = ?")
      .run(name, now, id);
    return getProject(owner, id);
  }

  // Déplacement : il faut aussi être membre de l'espace d'arrivée.
  if (patch.orgId !== null) {
    const destination = database
      .prepare(
        "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
      )
      .get(patch.orgId, owner);
    if (!destination) return undefined;
  }

  database
    .prepare("UPDATE projects SET name = ?, org_id = ?, updated_at = ? WHERE id = ?")
    .run(name, patch.orgId, now, id);
  return getProject(owner, id);
}

export async function recordPublishedSite(
  owner: string,
  projectId: string,
  slug: string,
  url: string,
): Promise<void> {
  getDatabase()
    .prepare(
      "INSERT OR REPLACE INTO published_sites (slug, project_id, owner, url, published_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(slug, projectId, owner, url, new Date().toISOString());
}

export async function listPublishedSites(
  owner: string,
): Promise<PublishedSite[]> {
  const rows = getDatabase()
    .prepare(
      `SELECT slug, project_id, url, published_at FROM published_sites
       WHERE owner = ?
          OR project_id IN (SELECT id FROM projects WHERE org_id IN (SELECT org_id FROM organization_members WHERE member = ?))
       ORDER BY published_at DESC`,
    )
    .all(owner, owner) as SiteRow[];
  return rows.map((row) => ({
    slug: row.slug,
    projectId: row.project_id,
    url: row.url,
    publishedAt: row.published_at,
  }));
}
