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
  const acceptsBody =
    method === "POST" || method === "PATCH" || method === "PUT";
  // Lecture brute : un JSON invalide doit produire un 400 explicite,
  // pas un corps silencieusement vide.
  const rawBody = acceptsBody ? await request.text().catch(() => "") : "";
  const url = new URL(request.url);
  const session = await auth();
  const identity = session?.user?.email ?? null;
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const bearer =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    null;
  const appIdentity = await resolveAppSession(projectId, bearer);

  // Les endpoints publics d'authentification (inscription, connexion,
  // récupération de mot de passe) ne doivent jamais être bloqués par un
  // middleware `auth` global : ils ont leurs propres protections (rate limit).
  const isPublicAuthEndpoint =
    segments[0] === "auth" &&
    ["signup", "login", "forgot-password", "reset-password", "verify-email", "resend-verification"].includes(
      segments[1] ?? "",
    );

  const middleware = await applyMiddleware(
    projectId,
    {
      method,
      ip,
      hasIdentity: Boolean(identity || appIdentity),
    },
    { skipAuth: isPublicAuthEndpoint },
  );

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
    if (status === 204 || status === 304) {
      return new Response(null, { status, headers: merged });
    }
    return Response.json(responseBody === undefined ? null : responseBody, {
      status,
      headers: merged,
    });
  };

  if (middleware.blocked) {
    return respond(
      middleware.blocked.status,
      middleware.blocked.body,
      middleware.blocked.headers,
    );
  }

  let body: unknown = null;
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      return respond(400, {
        error: "invalid_json",
        message: "Request body must be valid JSON",
      });
    }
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
  const functionResult = await executeFunction(
    projectId,
    method as BackendMethod,
    routePath,
    {
      query: Object.fromEntries(url.searchParams.entries()),
      body,
      identity,
      appIdentity,
      ip,
    },
  );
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

export async function PUT(request: Request, context: Context) {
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
