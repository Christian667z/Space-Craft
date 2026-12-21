import { exportPageToHtml } from "@spacecraft/components";
import { projectSchema, type Project } from "@spacecraft/studio-core";
import { getDatabase } from "./db";
import { listProjects } from "./projects";

/** Nombre maximum de miniatures générées par requête (les autres au prochain passage). */
const BATCH_SIZE = 4;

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
export function ensureTemplatePreviews(): void {
  const database = getDatabase();
  const rows = database
    .prepare(
      "SELECT id, document FROM templates WHERE preview_html IS NULL LIMIT ?",
    )
    .all(BATCH_SIZE) as Array<{ id: string; document: string }>;
  for (const row of rows) {
    const preview = renderProjectPreview(JSON.parse(row.document) as unknown);
    if (preview) {
      database
        .prepare("UPDATE templates SET preview_html = ? WHERE id = ?")
        .run(preview, row.id);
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
  const database = getDatabase();
  let generated = 0;
  for (const project of projects) {
    // Seule une miniature marquée "ready" est considérée comme valide ;
    // un statut absent ou "failed" déclenche une régénération.
    if (project.previewHtml && project.previewStatus === "ready") continue;
    if (generated >= BATCH_SIZE) break;
    generated++;
    const preview = renderProjectPreview(project.document);
    database
      .prepare("UPDATE projects SET preview_html = ?, preview_status = ? WHERE id = ?")
      .run(preview ?? null, preview ? "ready" : "failed", project.id);
    project.previewHtml = preview;
    project.previewStatus = preview ? "ready" : "failed";
  }
}
