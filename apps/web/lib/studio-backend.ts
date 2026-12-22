import { getDatabase } from "./db";
import { canWriteProject, getProject, getProjectById } from "./projects";
import {
  createRecord,
  deleteRecord,
  getRecord,
  listRecords,
  StudioError,
  updateRecord,
} from "./studio-database";

/**
 * Backend Studio : routes API d'un projet, exécutées par le runtime
 * `/api/app/[projectId]/[...path]` contre les tables du Database Studio.
 */

export type BackendMethod = "GET" | "POST" | "PATCH" | "DELETE";
export type BackendOperation = "list" | "get" | "create" | "update" | "delete";

export type BackendRoute = {
  id: string;
  projectId: string;
  method: BackendMethod;
  /** Chemin applicatif, ex. /products ou /products/:id */
  path: string;
  tableId?: string;
  tableName?: string;
  operation: BackendOperation;
  authRequired: boolean;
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
};

type RouteRow = {
  id: string;
  project_id: string;
  method: BackendMethod;
  path: string;
  table_id: string | null;
  operation: BackendOperation;
  auth_required: number;
  created_at: string;
  updated_at: string;
};

const METHODS: BackendMethod[] = ["GET", "POST", "PATCH", "DELETE"];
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
    authRequired: Boolean(row.auth_required),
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
  const rows = getDatabase()
    .prepare(
      `SELECT r.*, t.name AS table_name FROM backend_routes r
       LEFT JOIN studio_tables t ON t.id = r.table_id
       WHERE r.project_id = ? ORDER BY r.created_at ASC`,
    )
    .all(projectId) as Array<RouteRow & { table_name: string | null }>;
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
  },
): Promise<BackendRoute> {
  await requireWrite(owner, projectId);
  const method = input.method;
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
  const table = getDatabase()
    .prepare("SELECT id FROM studio_tables WHERE id = ? AND project_id = ?")
    .get(input.tableId, projectId);
  if (!table) {
    throw new StudioError("Table not found in this project", "invalid");
  }

  const existing = getDatabase()
    .prepare(
      "SELECT id FROM backend_routes WHERE project_id = ? AND method = ? AND path = ?",
    )
    .get(projectId, method, normalizedPath);
  if (existing) {
    throw new StudioError("This route already exists", "conflict");
  }

  const now = new Date().toISOString();
  const id = newId("rt");
  getDatabase()
    .prepare(
      `INSERT INTO backend_routes (id, project_id, method, path, table_id, operation, auth_required, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    )
    .run(id, projectId, method, normalizedPath, input.tableId, input.operation, now, now);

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
  const result = getDatabase()
    .prepare("DELETE FROM backend_routes WHERE id = ? AND project_id = ?")
    .run(routeId, projectId);
  return Number(result.changes) > 0;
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
  const rows = getDatabase()
    .prepare(
      "SELECT * FROM backend_logs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?",
    )
    .all(projectId, limit) as Array<{
    id: string;
    method: string;
    path: string;
    status: number;
    duration_ms: number;
    created_at: string;
  }>;
  return rows.map((row) => ({
    id: row.id,
    method: row.method,
    path: row.path,
    status: row.status,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
  }));
}

export function recordLog(
  projectId: string,
  method: string,
  path: string,
  status: number,
  durationMs: number,
): void {
  getDatabase()
    .prepare(
      "INSERT INTO backend_logs (id, project_id, method, path, status, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(newId("log"), projectId, method, path, status, durationMs, new Date().toISOString());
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

function routesForProject(projectId: string): BackendRoute[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM backend_routes WHERE project_id = ?")
    .all(projectId) as RouteRow[];
  return rows.map((row) => rowToRoute(row));
}

/** Exécute une route configurée contre les données réelles du projet. */
export async function executeRoute(
  projectId: string,
  method: BackendMethod,
  path: string,
  searchParams: URLSearchParams,
  body: unknown,
): Promise<RouteExecution> {
  const project = getProjectById(projectId);
  if (!project) {
    return { status: 404, body: { error: "Project not found" } };
  }
  const match = matchRoute(routesForProject(projectId), method, path);
  if (!match) {
    return { status: 404, body: { error: "Route not found" } };
  }
  const { route, params } = match;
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
        return { status: 200, body: { data: record } };
      }
      case "delete": {
        const deleted = await deleteRecord(
          owner,
          projectId,
          route.tableId,
          params.id ?? "",
        );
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
