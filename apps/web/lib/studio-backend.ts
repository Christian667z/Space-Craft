import { getDb } from "./db";
import { canWriteProject, getProject, getProjectById } from "./projects";
import { rateLimit } from "./rate-limit";
import { emitAutomationEvent } from "./studio-automation";
import {
  createRecord,
  deleteRecord,
  getRecord,
  listRecords,
  StudioError,
  updateRecord,
} from "./studio-database";
import type { AppIdentity } from "./studio-auth";

/**
 * Backend Studio : routes API d'un projet, exécutées par le runtime
 * `/api/app/[projectId]/[...path]` contre les tables du Database Studio.
 */

export type BackendMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type BackendOperation = "list" | "get" | "create" | "update" | "delete";

/**
 * Accès à un endpoint du runtime :
 * - public : tout le monde
 * - authenticated : session Space Craft requise (v1)
 * - admin : propriétaire ou admin de l'espace du projet
 * (les identités propres à l'application arriveront avec l'Authentication Builder)
 */
export type BackendAccess = "public" | "authenticated" | "admin";

export type BackendRoute = {
  id: string;
  projectId: string;
  method: BackendMethod;
  /** Chemin applicatif, ex. /products ou /products/:id */
  path: string;
  tableId?: string;
  tableName?: string;
  operation: BackendOperation;
  access: BackendAccess;
  /** Rôle applicatif exigé (Authentication Builder), si défini. */
  requiredRole?: string;
  createdAt: string;
  updatedAt: string;
};

export type BackendLog = {
  id: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  createdAt: string;
};

export type RouteExecution = {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
};

type RouteRow = {
  id: string;
  project_id: string;
  method: BackendMethod;
  path: string;
  table_id: string | null;
  operation: BackendOperation;
  auth_required: number;
  access: BackendAccess | null;
  required_role: string | null;
  created_at: string;
  updated_at: string;
};

const METHODS: BackendMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const OPERATIONS: BackendOperation[] = [
  "list",
  "get",
  "create",
  "update",
  "delete",
];
// /products, /products/:id, /shop/orders/:id…
const PATH_PATTERN = /^\/(?:[a-z0-9-]+|:\w+)(?:\/(?:[a-z0-9-]+|:\w+))*$/;

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function rowToRoute(row: RouteRow, tableName?: string): BackendRoute {
  return {
    id: row.id,
    projectId: row.project_id,
    method: row.method,
    path: row.path,
    tableId: row.table_id ?? undefined,
    tableName,
    operation: row.operation,
    access: row.access ?? "public",
    requiredRole: row.required_role ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Gestion des routes (authentifié, permissions projet) ----------

async function requireWrite(owner: string, projectId: string): Promise<void> {
  const project = await getProject(owner, projectId);
  if (!project) throw new StudioError("Project not found", "not_found");
  if (!(await canWriteProject(owner, project))) {
    throw new StudioError("You do not have edit rights on this project", "forbidden");
  }
}

export async function listRoutes(
  owner: string,
  projectId: string,
): Promise<BackendRoute[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<RouteRow & { table_name: string | null }>(
    `SELECT r.*, t.name AS table_name FROM backend_routes r
     LEFT JOIN studio_tables t ON t.id = r.table_id
     WHERE r.project_id = ? ORDER BY r.created_at ASC`,
    [projectId],
  );
  return rows.map((row) => rowToRoute(row, row.table_name ?? undefined));
}

export async function createRoute(
  owner: string,
  projectId: string,
  input: {
    method: BackendMethod;
    path: string;
    tableId: string;
    operation: BackendOperation;
    access?: BackendAccess;
    requiredRole?: string | null;
  },
): Promise<BackendRoute> {
  await requireWrite(owner, projectId);
  const method = input.method;
  const access: BackendAccess =
    input.access === "authenticated" || input.access === "admin"
      ? input.access
      : "public";
  const requiredRole = input.requiredRole?.trim() || null;
  const rawPath = String(input.path ?? "").trim();
  const normalizedPath =
    rawPath.startsWith("/") ? rawPath.toLowerCase() : `/${rawPath.toLowerCase()}`;

  if (!METHODS.includes(method)) {
    throw new StudioError("Invalid HTTP method", "invalid");
  }
  if (!OPERATIONS.includes(input.operation)) {
    throw new StudioError("Invalid operation", "invalid");
  }
  if (!PATH_PATTERN.test(normalizedPath)) {
    throw new StudioError(
      "Path must look like /products or /products/:id (lowercase)",
      "invalid",
    );
  }
  if (
    (input.operation === "get" ||
      input.operation === "update" ||
      input.operation === "delete") &&
    !normalizedPath.includes(":id")
  ) {
    throw new StudioError(
      "This operation needs an :id segment (e.g. /products/:id)",
      "invalid",
    );
  }
  const db = await getDb();
  const table = await db.get(
    "SELECT id FROM studio_tables WHERE id = ? AND project_id = ?",
    [input.tableId, projectId],
  );
  if (!table) {
    throw new StudioError("Table not found in this project", "invalid");
  }
  if (requiredRole) {
    const role = await db.get(
      "SELECT id FROM app_roles WHERE project_id = ? AND name = ?",
      [projectId, requiredRole],
    );
    if (!role) {
      throw new StudioError(
        `Role "${requiredRole}" does not exist in this project`,
        "invalid",
      );
    }
  }

  const existing = await db.get(
    "SELECT id FROM backend_routes WHERE project_id = ? AND method = ? AND path = ?",
    [projectId, method, normalizedPath],
  );
  if (existing) {
    throw new StudioError("This route already exists", "conflict");
  }

  const now = new Date().toISOString();
  const id = newId("rt");
  await db.run(
    `INSERT INTO backend_routes (id, project_id, method, path, table_id, operation, auth_required, access, required_role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      method,
      normalizedPath,
      input.tableId,
      input.operation,
      access,
      requiredRole,
      now,
      now,
    ],
  );

  const routes = await listRoutes(owner, projectId);
  const created = routes.find((route) => route.id === id);
  if (!created) throw new StudioError("Route not found after insert", "not_found");
  return created;
}

export async function deleteRoute(
  owner: string,
  projectId: string,
  routeId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM backend_routes WHERE id = ? AND project_id = ?",
    [routeId, projectId],
  );
  return result.changes > 0;
}

/** Met à jour les options d'une route (accès, rôle requis). */
export async function updateRoute(
  owner: string,
  projectId: string,
  routeId: string,
  patch: { access?: BackendAccess; requiredRole?: string | null },
): Promise<BackendRoute> {
  await requireWrite(owner, projectId);
  const database = await getDb();
  const row = await database.get<RouteRow>(
    "SELECT * FROM backend_routes WHERE id = ? AND project_id = ?",
    [routeId, projectId],
  );
  if (!row) throw new StudioError("Route not found", "not_found");
  const current = rowToRoute(row);
  const access =
    patch.access === "authenticated" || patch.access === "admin"
      ? patch.access
      : patch.access === "public"
        ? "public"
        : current.access;
  const requiredRole =
    patch.requiredRole === undefined
      ? (current.requiredRole ?? null)
      : patch.requiredRole?.trim() || null;
  if (requiredRole) {
    const role = await database.get(
      "SELECT id FROM app_roles WHERE project_id = ? AND name = ?",
      [projectId, requiredRole],
    );
    if (!role) {
      throw new StudioError(
        `Role "${requiredRole}" does not exist in this project`,
        "invalid",
      );
    }
  }
  await database.run(
    "UPDATE backend_routes SET access = ?, required_role = ?, updated_at = ? WHERE id = ?",
    [access, requiredRole, new Date().toISOString(), routeId],
  );
  const updated = await database.get<RouteRow & { table_name: string | null }>(
    `SELECT r.*, t.name AS table_name FROM backend_routes r
     LEFT JOIN studio_tables t ON t.id = r.table_id WHERE r.id = ?`,
    [routeId],
  );
  if (!updated) throw new StudioError("Route not found", "not_found");
  return rowToRoute(updated, updated.table_name ?? undefined);
}

// ---------- Journal ----------

export async function listLogs(
  owner: string,
  projectId: string,
  limit = 12,
): Promise<BackendLog[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    method: string;
    path: string;
    status: number;
    duration_ms: number;
    created_at: string;
  }>(
    "SELECT * FROM backend_logs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?",
    [projectId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    method: row.method,
    path: row.path,
    status: row.status,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
  }));
}

export async function recordLog(
  projectId: string,
  method: string,
  path: string,
  status: number,
  durationMs: number,
): Promise<void> {
  const db = await getDb();
  await db.run(
    "INSERT INTO backend_logs (id, project_id, method, path, status, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [newId("log"), projectId, method, path, status, durationMs, new Date().toISOString()],
  );
}

// ---------- Matching & exécution (runtime public de l'application) ----------

/** Compare un chemin configuré (/products/:id) au chemin reçu (/products/rec_123). */
export function matchPath(
  pattern: string,
  actual: string,
): Record<string, string> | undefined {
  const patternParts = pattern.split("/").filter(Boolean);
  const actualParts = actual.split("/").filter(Boolean);
  if (patternParts.length !== actualParts.length) return undefined;
  const params: Record<string, string> = {};
  for (let index = 0; index < patternParts.length; index++) {
    const expected = patternParts[index];
    const received = actualParts[index];
    if (expected.startsWith(":")) {
      params[expected.slice(1)] = decodeURIComponent(received);
    } else if (expected !== received) {
      return undefined;
    }
  }
  return params;
}

export function matchRoute(
  routes: BackendRoute[],
  method: BackendMethod,
  path: string,
): { route: BackendRoute; params: Record<string, string> } | undefined {
  for (const route of routes) {
    if (route.method !== method) continue;
    const params = matchPath(route.path, path);
    if (params) return { route, params };
  }
  return undefined;
}

async function routesForProject(projectId: string): Promise<BackendRoute[]> {
  const db = await getDb();
  const rows = await db.all<RouteRow>(
    "SELECT * FROM backend_routes WHERE project_id = ?",
    [projectId],
  );
  return rows.map((row) => rowToRoute(row));
}

/** Exécute une route configurée contre les données réelles du projet. */
export async function executeRoute(
  projectId: string,
  method: BackendMethod,
  path: string,
  searchParams: URLSearchParams,
  body: unknown,
  context: {
    identity?: string | null;
    appIdentity?: AppIdentity | null;
    ip?: string;
  } = {},
): Promise<RouteExecution> {
  const project = await getProjectById(projectId);
  if (!project) {
    return { status: 404, body: { error: "Project not found" } };
  }
  const match = matchRoute(await routesForProject(projectId), method, path);
  if (!match) {
    return { status: 404, body: { error: "Route not found" } };
  }
  const { route, params } = match;

  // ---- Rate limiting (persisté en base, compatible serverless) ----
  const ip = context.ip ?? "unknown";
  const perMinute = Number(process.env.APP_RATE_LIMIT ?? 120);
  const globalLimit = await rateLimit(
    `app:${projectId}:${ip}`,
    perMinute,
    60_000,
  );
  if (!globalLimit.allowed) {
    return {
      status: 429,
      body: { error: "Too many requests" },
      headers: {
        "Retry-After": String(Math.ceil(globalLimit.retryAfterMs / 1000)),
      },
    };
  }
  const endpointLimit = await rateLimit(
    `app:${projectId}:${route.id}:${ip}`,
    Math.max(10, Math.floor(perMinute / 2)),
    60_000,
  );
  if (!endpointLimit.allowed) {
    return {
      status: 429,
      body: { error: "Too many requests" },
      headers: {
        "Retry-After": String(Math.ceil(endpointLimit.retryAfterMs / 1000)),
      },
    };
  }

  // ---- Contrôle d'accès côté serveur (jamais uniquement côté frontend) ----
  const identity = context.identity ?? null;
  const appIdentity = context.appIdentity ?? null;
  if (route.access === "authenticated" && !identity && !appIdentity) {
    return {
      status: 401,
      body: { error: "Unauthorized", message: "Sign in required" },
    };
  }
  if (
    route.access === "authenticated" &&
    !identity &&
    appIdentity &&
    !appIdentity.emailVerified
  ) {
    return {
      status: 403,
      body: {
        error: "email_not_verified",
        message: "Confirm your email address to use this endpoint.",
      },
    };
  }
  if (route.access === "admin") {
    if (!identity) {
      return {
        status: 401,
        body: { error: "Unauthorized", message: "Sign in required" },
      };
    }
    if (!(await canWriteProject(identity, project))) {
      return {
        status: 403,
        body: { error: "Forbidden", message: "No access to this endpoint" },
      };
    }
  }
  if (route.requiredRole) {
    const hasRole =
      appIdentity?.roles.includes(route.requiredRole as string) ?? false;
    const ownerBypass = identity
      ? await canWriteProject(identity, project)
      : false;
    if (!hasRole && !ownerBypass) {
      return {
        status: appIdentity || identity ? 403 : 401,
        body: {
          error: appIdentity || identity ? "Forbidden" : "Unauthorized",
          message: `Role "${route.requiredRole}" required`,
        },
      };
    }
  }

  if (!route.tableId) {
    return { status: 400, body: { error: "Route has no table configured" } };
  }
  const owner = project.owner;

  try {
    switch (route.operation) {
      case "list": {
        const page = Number(searchParams.get("page") ?? 1) || 1;
        const limit = Number(searchParams.get("limit") ?? 10) || 10;
        const search = searchParams.get("search") ?? undefined;
        const result = await listRecords(owner, projectId, route.tableId, {
          page,
          limit,
          search,
        });
        return {
          status: 200,
          body: {
            data: result.records,
            total: result.total,
            page: result.page,
            limit: result.limit,
          },
        };
      }
      case "get": {
        const record = await getRecord(
          owner,
          projectId,
          route.tableId,
          params.id ?? "",
        );
        return record
          ? { status: 200, body: { data: record } }
          : { status: 404, body: { error: "Record not found" } };
      }
      case "create": {
        const data =
          body && typeof body === "object" && "data" in body
            ? (body as { data: Record<string, unknown> }).data
            : ((body ?? {}) as Record<string, unknown>);
        const record = await createRecord(owner, projectId, route.tableId, data);
        await emitAutomationEvent(projectId, route.tableId, "created", record);
        return { status: 201, body: { data: record } };
      }
      case "update": {
        const data =
          body && typeof body === "object" && "data" in body
            ? (body as { data: Record<string, unknown> }).data
            : ((body ?? {}) as Record<string, unknown>);
        const record = await updateRecord(
          owner,
          projectId,
          route.tableId,
          params.id ?? "",
          data,
        );
        await emitAutomationEvent(projectId, route.tableId, "updated", record);
        return { status: 200, body: { data: record } };
      }
      case "delete": {
        const existing = await getRecord(
          owner,
          projectId,
          route.tableId,
          params.id ?? "",
        );
        const deleted = await deleteRecord(
          owner,
          projectId,
          route.tableId,
          params.id ?? "",
        );
        if (deleted && existing) {
          await emitAutomationEvent(
            projectId,
            route.tableId,
            "deleted",
            existing,
          );
        }
        return deleted
          ? { status: 200, body: { data: { id: params.id } } }
          : { status: 404, body: { error: "Record not found" } };
      }
      default:
        return { status: 400, body: { error: "Unsupported operation" } };
    }
  } catch (error) {
    if (error instanceof StudioError) {
      const status =
        error.code === "not_found"
          ? 404
          : error.code === "forbidden"
            ? 403
            : error.code === "conflict"
              ? 409
              : 400;
      return { status, body: { error: error.code, message: error.message } };
    }
    console.error("[backend runtime]", error);
    return { status: 500, body: { error: "Internal error" } };
  }
}
