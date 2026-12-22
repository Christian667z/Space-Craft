import { exportPageToHtml } from "@spacecraft/components";
import { projectSchema, type Project } from "@spacecraft/studio-core";
import { getDb } from "./db";
import { listProjects, upsertProject } from "./projects";

/** Nombre maximum de miniatures générées par requête (les autres au prochain passage). */
const BATCH_SIZE = 4;
/** Délai avant de retenter une miniature en échec. */
const RETRY_DELAY_MS = 10 * 60 * 1000;
/** Nombre maximum de tentatives avant d'abandonner (régénération manuelle possible). */
const MAX_ATTEMPTS = 5;

/** Rend la miniature HTML (première page) d'un document projet. */
export function renderProjectPreview(document: unknown): string | undefined {
  const parsed = projectSchema.safeParse(document);
  if (!parsed.success) return undefined;
  const project = parsed.data as unknown as Project;
  try {
    return exportPageToHtml(project, project.pages[0].id);
  } catch {
    return undefined;
  }
}

/**
 * Génère les miniatures des templates marketplace manquantes.
 * Traitement par lots : la première visite ne bloque pas sur tout le catalogue.
 */
export async function ensureTemplatePreviews(): Promise<void> {
  const db = await getDb();
  const rows = await db.all<{ id: string; document: string }>(
    "SELECT id, document FROM templates WHERE preview_html IS NULL LIMIT ?",
    [BATCH_SIZE],
  );
  for (const row of rows) {
    const preview = renderProjectPreview(JSON.parse(row.document) as unknown);
    if (preview) {
      await db.run("UPDATE templates SET preview_html = ? WHERE id = ?", [
        preview,
        row.id,
      ]);
    }
  }
}

/**
 * Génère les miniatures manquantes des projets (par lots).
 * preview_status : ready quand la miniature est valide, failed sinon
 * (elle sera retentée, mais n'est jamais affichée comme valide).
 */
export async function ensureProjectPreviews(owner: string): Promise<void> {
  const projects = await listProjects(owner);
  const db = await getDb();
  let generated = 0;
  for (const project of projects) {
    // Seule une miniature marquée "ready" est considérée comme valide.
    if (project.previewHtml && project.previewStatus === "ready") continue;
    if (generated >= BATCH_SIZE) break;
    // Abandon après trop d'échecs (une régénération manuelle reste possible).
    if (project.previewAttempts >= MAX_ATTEMPTS) continue;
    // Backoff : pas de nouvelle tentative juste après un échec.
    const lastAttempt = project.previewLastAttemptAt
      ? Date.parse(project.previewLastAttemptAt)
      : 0;
    if (lastAttempt && Date.now() - lastAttempt < RETRY_DELAY_MS) continue;

    generated++;
    const preview = renderProjectPreview(project.document);
    const now = new Date().toISOString();
    await db.run(
      `UPDATE projects SET
         preview_html = ?,
         preview_status = ?,
         preview_at = ?,
         preview_attempts = preview_attempts + 1,
         preview_last_attempt_at = ?
       WHERE id = ?`,
      [
        preview ?? null,
        preview ? "ready" : "failed",
        preview ? now : null,
        now,
        project.id,
      ],
    );
  }
}

/**
 * Régénération manuelle d'une miniature (ignore le backoff).
 * Passe par upsertProject → les permissions d'écriture sont appliquées
 * (ProjectPermissionError pour un membre simple).
 */
export async function regenerateProjectPreview(
  owner: string,
  id: string,
): Promise<boolean> {
  const project = (await listProjects(owner)).find((item) => item.id === id);
  if (!project) return false;
  const preview = renderProjectPreview(project.document);
  await upsertProject(owner, {
    id,
    name: project.name,
    document: project.document,
    previewHtml: preview,
  });
  // Une régénération manuelle remet le compteur d'échecs à zéro.
  const db = await getDb();
  await db.run(
    "UPDATE projects SET preview_attempts = 0, preview_last_attempt_at = ? WHERE id = ?",
    [new Date().toISOString(), id],
  );
  return Boolean(preview);
}
