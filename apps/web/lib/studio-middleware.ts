import { getDb } from "./db";
import { canWriteProject, getProject } from "./projects";
import { rateLimit } from "./rate-limit";
import { StudioError } from "./studio-database";

/**
 * Middleware du Backend Studio, appliqué à chaque requête du runtime
 * dans l'ordre défini : CORS, en-têtes, rate limit, authentification.
 */

export type MiddlewareType = "cors" | "header" | "rate_limit" | "auth";

export type BackendMiddleware = {
  id: string;
  projectId: string;
  name: string;
  type: MiddlewareType;
  config: Record<string, unknown>;
  position: number;
  enabled: boolean;
  createdAt: string;
};

const TYPES: MiddlewareType[] = ["cors", "header", "rate_limit", "auth"];
const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/;

type MiddlewareRow = {
  id: string;
  project_id: string;
  name: string;
  type: MiddlewareType;
  config: string;
  position: number;
  enabled: number;
  created_at: string;
};

function rowToMiddleware(row: MiddlewareRow): BackendMiddleware {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    type: row.type,
    config: JSON.parse(row.config) as Record<string, unknown>,
    position: Number(row.position),
    enabled: Boolean(row.enabled),
    createdAt: row.created_at,
  };
}

function validateType(type: string): asserts type is MiddlewareType {
  if (!TYPES.includes(type as MiddlewareType)) {
    throw new StudioError("Invalid middleware type", "invalid");
  }
}

function validateConfig(
  type: MiddlewareType,
  config: Record<string, unknown>,
): Record<string, unknown> {
  if (type === "header") {
    const name = String(config.name ?? "").trim();
    const value = String(config.value ?? "");
    if (!HEADER_NAME.test(name)) {
      throw new StudioError("Invalid header name", "invalid");
    }
    if (/[\r\n]/.test(value)) {
      throw new StudioError("Header value cannot contain line breaks", "invalid");
    }
    return { name, value: value.slice(0, 500) };
  }
  if (type === "cors") {
    return {
      origin: String(config.origin ?? "*").slice(0, 200),
      methods: String(config.methods ?? "GET,POST,PATCH,DELETE,OPTIONS"),
      headers: String(config.headers ?? "content-type,authorization"),
    };
  }
  if (type === "rate_limit") {
    const perMinute = Number(config.perMinute ?? 60);
    return {
      perMinute: Number.isFinite(perMinute)
        ? Math.min(10_000, Math.max(1, Math.floor(perMinute)))
        : 60,
    };
  }
  return {};
}

async function requireWrite(owner: string, projectId: string): Promise<void> {
  const project = await getProject(owner, projectId);
  if (!project) throw new StudioError("Project not found", "not_found");
  if (!(await canWriteProject(owner, project))) {
    throw new StudioError(
      "You do not have edit rights on this project",
      "forbidden",
    );
  }
}

export async function listMiddleware(
  owner: string,
  projectId: string,
): Promise<BackendMiddleware[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<MiddlewareRow>(
    "SELECT * FROM backend_middleware WHERE project_id = ? ORDER BY position ASC, created_at ASC",
    [projectId],
  );
  return rows.map(rowToMiddleware);
}

export async function createMiddleware(
  owner: string,
  projectId: string,
  input: { name: string; type: MiddlewareType; config?: Record<string, unknown> },
): Promise<BackendMiddleware> {
  await requireWrite(owner, projectId);
  validateType(input.type);
  const name = String(input.name ?? "").trim().slice(0, 80);
  if (!name) throw new StudioError("Middleware name is required", "invalid");
  const config = validateConfig(input.type, input.config ?? {});
  const db = await getDb();
  const max = await db.get<{ max: number }>(
    "SELECT COALESCE(MAX(position), -1) AS max FROM backend_middleware WHERE project_id = ?",
    [projectId],
  );
  const id = `mw_${Math.random().toString(36).slice(2, 10)}`;
  await db.run(
    "INSERT INTO backend_middleware (id, project_id, name, type, config, position, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
    [
      id,
      projectId,
      name,
      input.type,
      JSON.stringify(config),
      Number(max?.max ?? -1) + 1,
      new Date().toISOString(),
    ],
  );
  const row = await db.get<MiddlewareRow>(
    "SELECT * FROM backend_middleware WHERE id = ?",
    [id],
  );
  if (!row) throw new StudioError("Middleware not found after insert", "not_found");
  return rowToMiddleware(row);
}

export async function updateMiddleware(
  owner: string,
  projectId: string,
  middlewareId: string,
  patch: { enabled?: boolean; config?: Record<string, unknown>; position?: number },
): Promise<BackendMiddleware> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const row = await db.get<MiddlewareRow>(
    "SELECT * FROM backend_middleware WHERE id = ? AND project_id = ?",
    [middlewareId, projectId],
  );
  if (!row) throw new StudioError("Middleware not found", "not_found");
  const current = rowToMiddleware(row);
  const config =
    patch.config !== undefined
      ? validateConfig(current.type, patch.config)
      : current.config;
  await db.run(
    "UPDATE backend_middleware SET enabled = ?, config = ?, position = ? WHERE id = ?",
    [
      patch.enabled === undefined ? (current.enabled ? 1 : 0) : patch.enabled ? 1 : 0,
      JSON.stringify(config),
      patch.position === undefined ? current.position : Math.max(0, patch.position),
      middlewareId,
    ],
  );
  const updated = await db.get<MiddlewareRow>(
    "SELECT * FROM backend_middleware WHERE id = ?",
    [middlewareId],
  );
  if (!updated) throw new StudioError("Middleware not found", "not_found");
  return rowToMiddleware(updated);
}

export async function deleteMiddleware(
  owner: string,
  projectId: string,
  middlewareId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM backend_middleware WHERE id = ? AND project_id = ?",
    [middlewareId, projectId],
  );
  return result.changes > 0;
}

export type MiddlewareOutcome = {
  /** Réponse immédiate (CORS preflight, 401, 429…). */
  blocked?: {
    status: number;
    body: unknown;
    headers?: Record<string, string>;
  };
  headers: Record<string, string>;
  /** Un middleware `auth` exige une identité. */
  requireIdentity: boolean;
};

/** Applique les middlewares actifs d'un projet à une requête entrante. */
export async function applyMiddleware(
  projectId: string,
  request: { method: string; ip: string; hasIdentity: boolean },
  options: { skipAuth?: boolean } = {},
): Promise<MiddlewareOutcome> {
  const db = await getDb();
  const rows = await db.all<MiddlewareRow>(
    "SELECT * FROM backend_middleware WHERE project_id = ? AND enabled = 1 ORDER BY position ASC, created_at ASC",
    [projectId],
  );
  const headers: Record<string, string> = {};
  let requireIdentity = false;

  for (const row of rows) {
    const middleware = rowToMiddleware(row);
    if (middleware.type === "cors") {
      const config = middleware.config as {
        origin?: string;
        methods?: string;
        headers?: string;
      };
      headers["Access-Control-Allow-Origin"] = config.origin ?? "*";
      headers["Access-Control-Allow-Methods"] =
        config.methods ?? "GET,POST,PATCH,DELETE,OPTIONS";
      headers["Access-Control-Allow-Headers"] =
        config.headers ?? "content-type,authorization";
      if (request.method === "OPTIONS") {
        return { blocked: { status: 204, body: null, headers }, headers, requireIdentity };
      }
    }
    if (middleware.type === "header") {
      const config = middleware.config as { name?: string; value?: string };
      if (config.name) headers[config.name] = config.value ?? "";
    }
    if (middleware.type === "rate_limit") {
      const config = middleware.config as { perMinute?: number };
      const limit = await rateLimit(
        `mw:${projectId}:${middleware.id}:${request.ip}`,
        Number(config.perMinute ?? 60),
        60_000,
      );
      if (!limit.allowed) {
        return {
          blocked: {
            status: 429,
            body: { error: "Too many requests" },
            headers: {
              ...headers,
              "Retry-After": String(Math.ceil(limit.retryAfterMs / 1000)),
            },
          },
          headers,
          requireIdentity,
        };
      }
    }
    if (middleware.type === "auth" && !options.skipAuth) {
      requireIdentity = true;
    }
  }

  if (requireIdentity && !request.hasIdentity) {
    return {
      blocked: {
        status: 401,
        body: { error: "Unauthorized", message: "Sign in required" },
        headers,
      },
      headers,
      requireIdentity,
    };
  }
  return { headers, requireIdentity };
}
