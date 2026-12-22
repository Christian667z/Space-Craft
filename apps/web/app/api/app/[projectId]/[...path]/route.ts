import {
  executeRoute,
  recordLog,
  type BackendMethod,
} from "@/lib/studio-backend";

type Context = { params: Promise<{ projectId: string; path?: string[] }> };

/**
 * Runtime public de l'application de l'utilisateur :
 * /api/app/<projectId>/<...path> exécute la route configurée dans le
 * Backend Studio contre les données réelles du projet.
 */
async function handle(request: Request, context: Context): Promise<Response> {
  const { projectId, path } = await context.params;
  const segments = path ?? [];
  const started = Date.now();
  const method = request.method as BackendMethod;
  const body =
    method === "POST" || method === "PATCH"
      ? await request.json().catch(() => null)
      : null;
  const url = new URL(request.url);

  const result = await executeRoute(
    projectId,
    method,
    `/${segments.join("/")}`,
    url.searchParams,
    body,
  );

  // Journal d'exécution (best effort : ne doit jamais casser la réponse).
  try {
    recordLog(
      projectId,
      method,
      `/${segments.join("/")}`,
      result.status,
      Date.now() - started,
    );
  } catch {
    // ignore
  }

  return Response.json(result.body, { status: result.status });
}

export async function GET(request: Request, context: Context) {
  return handle(request, context);
}

export async function POST(request: Request, context: Context) {
  return handle(request, context);
}

export async function PATCH(request: Request, context: Context) {
  return handle(request, context);
}

export async function DELETE(request: Request, context: Context) {
  return handle(request, context);
}
