import { auth } from "@/auth";
import { getProjectById } from "@/lib/projects";
import {
  executeRoute,
  recordLog,
  type BackendMethod,
} from "@/lib/studio-backend";
import { handleAuthRuntime, resolveAppSession } from "@/lib/studio-auth";
import { executeFunction } from "@/lib/studio-functions";
import { applyMiddleware } from "@/lib/studio-middleware";

type Context = { params: Promise<{ projectId: string; path?: string[] }> };

/**
 * Runtime public de l'application de l'utilisateur :
 * /api/app/<projectId>/<...path>
 * - applique les middlewares du projet (CORS, en-têtes, rate limit, auth) ;
 * - gère les endpoints intégrés /auth/* (Authentication Builder) ;
 * - exécute une route CRUD du Backend Studio, sinon une fonction sandbox.
 */
async function handle(request: Request, context: Context): Promise<Response> {
  const { projectId, path } = await context.params;
  const segments = path ?? [];
  const started = Date.now();
  const method = request.method;
  const body =
    method === "POST" || method === "PATCH" || method === "PUT"
      ? await request.json().catch(() => null)
      : null;
  const url = new URL(request.url);
  const session = await auth();
  const identity = session?.user?.email ?? null;
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const bearer =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    null;
  const appIdentity = await resolveAppSession(projectId, bearer);

  const middleware = await applyMiddleware(projectId, {
    method,
    ip,
    hasIdentity: Boolean(identity || appIdentity),
  });

  const respond = async (
    status: number,
    responseBody: unknown,
    headers?: Record<string, string>,
  ): Promise<Response> => {
    try {
      await recordLog(
        projectId,
        method,
        `/${segments.join("/")}`,
        status,
        Date.now() - started,
      );
    } catch {
      // le journal ne doit jamais casser la réponse
    }
    const merged = { ...middleware.headers, ...headers };
    if (status === 204) {
      return new Response(null, { status, headers: merged });
    }
    return Response.json(responseBody, { status, headers: merged });
  };

  if (middleware.blocked) {
    return respond(
      middleware.blocked.status,
      middleware.blocked.body,
      middleware.blocked.headers,
    );
  }

  if (!(await getProjectById(projectId))) {
    return respond(404, { error: "Project not found" });
  }

  // Endpoints intégrés d'authentification applicative.
  const authResult = await handleAuthRuntime(
    projectId,
    segments,
    method,
    body,
    bearer,
    ip,
  );
  if (authResult) {
    return respond(authResult.status, authResult.body);
  }

  const routePath = `/${segments.join("/")}`;
  const result = await executeRoute(
    projectId,
    method as BackendMethod,
    routePath,
    url.searchParams,
    body,
    { identity, appIdentity, ip },
  );
  if (result.status !== 404) {
    return respond(result.status, result.body, result.headers);
  }

  // Pas de route CRUD : tenter une fonction du Function Builder.
  const functionResult = await executeFunction(projectId, method as BackendMethod, routePath, {
    query: Object.fromEntries(url.searchParams.entries()),
    body,
    user:
      appIdentity ??
      (identity ? { email: identity } : null),
  });
  if (functionResult) {
    return respond(
      functionResult.status,
      functionResult.ok
        ? functionResult.body
        : { error: functionResult.error ?? "Function failed" },
      functionResult.headers,
    );
  }

  return respond(404, { error: "Route not found" });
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

export async function OPTIONS(request: Request, context: Context) {
  return handle(request, context);
}
