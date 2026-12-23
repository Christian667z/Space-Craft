import { adaptHtmlForBase, resolveAppFile } from "@/lib/app-runtime";
import { getActiveDeployment, publishedFiles } from "@/lib/deployments";

type Context = { params: Promise<{ slug: string; path?: string[] }> };

/**
 * Application publiée : /p/<slug>/<...path>
 * Sert le SNAPSHOT du design publié, tandis que l'API, l'authentification,
 * la base et les automations du projet restent live sous la même origine.
 */
export async function GET(_request: Request, context: Context) {
  const { slug, path = [] } = await context.params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return new Response("Not found", { status: 404 });
  }
  const active = await getActiveDeployment(slug);
  if (!active) {
    return new Response("This app is not published", { status: 404 });
  }
  const files = publishedFiles(active.document, active.projectId);
  if (!files) {
    return new Response("Invalid published document", { status: 500 });
  }
  const file = resolveAppFile(files, path);
  if (!file) {
    return new Response("Page not found", { status: 404 });
  }
  const content = file.mimeType.startsWith("text/html")
    ? adaptHtmlForBase(file.content, `/p/${slug}`)
    : file.content;
  return new Response(content, {
    headers: {
      "content-type": file.mimeType,
      "cache-control": "public, max-age=60",
      "x-spacecraft-deployment": active.deployment.id,
    },
  });
}
