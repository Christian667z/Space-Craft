import { getProjectById } from "@/lib/projects";
import { getDb } from "@/lib/db";
import { adaptHtmlForBase, mimeTypeOf, resolveAppFile } from "@/lib/app-runtime";
import { exportSite } from "@spacecraft/components";
import { projectSchema, type Project } from "@spacecraft/studio-core";

type Context = { params: Promise<{ projectId: string; path?: string[] }> };

/**
 * Runtime public de l'application complète :
 * /app/<projectId>/<...path> rend le design VIVANT du projet (document JSON),
 * avec son API (/api/app/<projectId>), sa base, son auth et ses automations
 * sur la même origine. Aucune publication nécessaire.
 */
export async function GET(_request: Request, context: Context) {
  const { projectId, path = [] } = await context.params;
  const project = await getProjectById(projectId);
  if (!project) {
    return new Response("Application not found", { status: 404 });
  }
  const db = await getDb();
  const row = await db.get<{ document: string }>(
    "SELECT document FROM projects WHERE id = ?",
    [projectId],
  );
  if (!row) {
    return new Response("Application not found", { status: 404 });
  }
  let document: unknown;
  try {
    document = JSON.parse(row.document);
  } catch {
    return new Response("Invalid project document", { status: 500 });
  }
  const parsed = projectSchema.safeParse(document);
  if (!parsed.success) {
    return new Response("Invalid project document", { status: 500 });
  }
  const projectData = parsed.data as unknown as Project;
  // L'application et son API partagent la même origine.
  if (!projectData.settings.apiBaseUrl?.trim()) {
    projectData.settings.apiBaseUrl = `/api/app/${projectId}`;
  }

  const files = exportSite(projectData);
  const file = resolveAppFile(files, path);
  if (!file) {
    return new Response("Page not found", {
      status: 404,
      headers: { "content-type": mimeTypeOf("txt") },
    });
  }
  const content = file.mimeType.startsWith("text/html")
    ? adaptHtmlForBase(file.content, `/app/${projectId}`)
    : file.content;
  return new Response(content, {
    headers: {
      "content-type": file.mimeType,
      // Le design peut changer à tout moment : pas de cache long.
      "cache-control": "no-store",
    },
  });
}
