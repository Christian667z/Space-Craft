import { exportPageToHtml } from "@spacecraft/components";
import { projectSchema, type Project } from "@spacecraft/studio-core";
import { getDatabase } from "./db";
import { listProjects } from "./projects";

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
 * Remplit les miniatures manquantes (anciens projets) une seule fois.
 * Les projets sauvegardés ensuite ont leur miniature mise à jour à la sauvegarde.
 */
export async function ensureProjectPreviews(owner: string): Promise<void> {
  const projects = await listProjects(owner);
  const database = getDatabase();
  for (const project of projects) {
    if (project.previewHtml) continue;
    const preview = renderProjectPreview(project.document);
    if (!preview) continue;
    database
      .prepare("UPDATE projects SET preview_html = ? WHERE id = ?")
      .run(preview, project.id);
    project.previewHtml = preview;
  }
}
