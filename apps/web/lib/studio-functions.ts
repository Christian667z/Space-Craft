import { getDb } from "./db";
import { getServerEnv } from "./env-vars";
import { runFunctionInSandbox, type SandboxResult } from "./function-sandbox";
import { canWriteProject, getProject, getProjectById } from "./projects";
import { rateLimit } from "./rate-limit";
import {
  matchPath,
  type BackendAccess,
  type BackendMethod,
} from "./studio-backend";
import { StudioError } from "./studio-database";
import type { AppIdentity } from "./studio-auth";

/**
 * Function Builder : fonctions JavaScript d'un projet, exécutées dans la
 * sandbox (worker + QuickJS WASM) par le runtime /api/app/[projectId]/[...path].
 */

export type BackendFunction = {
  id: string;
  projectId: string;
  name: string;
  method: BackendMethod;
  path: string;
  code: string;
  timeoutMs: number;
  access: BackendAccess;
  requiredRole?: string;
  createdAt: string;
  updatedAt: string;
};

export type FunctionIdentity = {
  email?: string;
  id?: string;
  roles?: string[];
};

const METHODS: BackendMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const PATH_PATTERN = /^\/(?:[a-z0-9-]+|:\w+)(?:\/(?:[a-z0-9-]+|:\w+))*$/;
const MAX_CODE = 60_000;

export const DEFAULT_FUNCTION_CODE = `// input = { method, path, params, query, body, user, env }
// Retourne { status, body, headers } ou directement une valeur.
const { body, user } = input;

return {
  status: 200,
  body: {
    message: "Hello from Space Craft",
    authenticated: Boolean(user && user.email),
    received: body ?? null,
  },
};
`;

type FunctionRow = {
  id: string;
  project_id: string;
  name: string;
  path: string;
  method: BackendMethod;
  code: string;
  timeout_ms: number;
  access: BackendAccess | null;
  required_role: string | null;
  created_at: string;
  updated_at: string;
};

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function rowToFunction(row: FunctionRow): BackendFunction {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    method: row.method,
    path: row.path,
    code: row.code,
    timeoutMs: Number(row.timeout_ms),
    access: row.access ?? "public",
    requiredRole: row.required_role ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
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

function normalizePath(raw: string): string {
  const trimmed = String(raw ?? "").trim().toLowerCase();
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function validateInput(input: {
  name?: string;
  method?: BackendMethod;
  path?: string;
  code?: string;
  timeoutMs?: number;
}): void {
  if (input.name !== undefined && !input.name.trim()) {
    throw new StudioError("Function name is required", "invalid");
  }
  if (input.method !== undefined && !METHODS.includes(input.method)) {
    throw new StudioError("Invalid HTTP method", "invalid");
  }
  if (input.path !== undefined && !PATH_PATTERN.test(normalizePath(input.path))) {
    throw new StudioError(
      "Path must look like /hello or /webhooks/:id (lowercase)",
      "invalid",
    );
  }
  if (input.code !== undefined) {
    if (!input.code.trim()) {
      throw new StudioError("Function code is required", "invalid");
    }
    if (input.code.length > MAX_CODE) {
      throw new StudioError("Function code is too long", "invalid");
    }
  }
  if (
    input.timeoutMs !== undefined &&
    (!Number.isFinite(input.timeoutMs) ||
      input.timeoutMs < 100 ||
      input.timeoutMs > 10_000)
  ) {
    throw new StudioError("Timeout must be between 100 and 10000 ms", "invalid");
  }
}

export async function listFunctions(
  owner: string,
  projectId: string,
): Promise<BackendFunction[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<FunctionRow>(
    "SELECT * FROM backend_functions WHERE project_id = ? ORDER BY created_at ASC",
    [projectId],
  );
  return rows.map(rowToFunction);
}

export async function getFunction(
  owner: string,
  projectId: string,
  functionId: string,
): Promise<BackendFunction> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const row = await db.get<FunctionRow>(
    "SELECT * FROM backend_functions WHERE id = ? AND project_id = ?",
    [functionId, projectId],
  );
  if (!row) throw new StudioError("Function not found", "not_found");
  return rowToFunction(row);
}

export async function createFunction(
  owner: string,
  projectId: string,
  input: {
    name: string;
    method: BackendMethod;
    path: string;
    code?: string;
    timeoutMs?: number;
    access?: BackendAccess;
    requiredRole?: string | null;
  },
): Promise<BackendFunction> {
  await requireWrite(owner, projectId);
  validateInput(input);
  const method = input.method;
  const path = normalizePath(input.path);
  const name = input.name.trim().slice(0, 80);
  const code = input.code ?? DEFAULT_FUNCTION_CODE;
  const timeoutMs = input.timeoutMs ?? 2000;
  const access: BackendAccess =
    input.access === "authenticated" || input.access === "admin"
      ? input.access
      : "public";
  const requiredRole = input.requiredRole?.trim() || null;

  const database = await getDb();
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
  const conflict = await database.get<{ id: string }>(
    "SELECT id FROM backend_functions WHERE project_id = ? AND method = ? AND path = ?",
    [projectId, method, path],
  );
  if (conflict) {
    throw new StudioError("A function with this method and path exists", "conflict");
  }
  const now = new Date().toISOString();
  const id = newId("fn");
  await database.run(
    `INSERT INTO backend_functions (id, project_id, name, path, method, code, timeout_ms, access, required_role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, projectId, name, path, method, code, timeoutMs, access, requiredRole, now, now],
  );
  return getFunction(owner, projectId, id);
}

export async function updateFunction(
  owner: string,
  projectId: string,
  functionId: string,
  patch: {
    name?: string;
    method?: BackendMethod;
    path?: string;
    code?: string;
    timeoutMs?: number;
    access?: BackendAccess;
    requiredRole?: string | null;
  },
): Promise<BackendFunction> {
  await requireWrite(owner, projectId);
  const current = await getFunction(owner, projectId, functionId);
  validateInput(patch);
  const name = patch.name?.trim() ?? current.name;
  const method = patch.method ?? current.method;
  const path = patch.path !== undefined ? normalizePath(patch.path) : current.path;
  const code = patch.code ?? current.code;
  const timeoutMs = patch.timeoutMs ?? current.timeoutMs;
  const access: BackendAccess =
    patch.access === "authenticated" || patch.access === "admin"
      ? patch.access
      : patch.access === "public"
        ? "public"
        : current.access;
  const requiredRole =
    patch.requiredRole === undefined
      ? (current.requiredRole ?? null)
      : patch.requiredRole?.trim() || null;

  const database = await getDb();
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
  const conflict = await database.get<{ id: string }>(
    "SELECT id FROM backend_functions WHERE project_id = ? AND method = ? AND path = ? AND id != ?",
    [projectId, method, path, functionId],
  );
  if (conflict) {
    throw new StudioError("A function with this method and path exists", "conflict");
  }
  await database.run(
    "UPDATE backend_functions SET name = ?, method = ?, path = ?, code = ?, timeout_ms = ?, access = ?, required_role = ?, updated_at = ? WHERE id = ?",
    [
      name,
      method,
      path,
      code,
      timeoutMs,
      access,
      requiredRole,
      new Date().toISOString(),
      functionId,
    ],
  );
  return getFunction(owner, projectId, functionId);
}

export async function deleteFunction(
  owner: string,
  projectId: string,
  functionId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM backend_functions WHERE id = ? AND project_id = ?",
    [functionId, projectId],
  );
  return result.changes > 0;
}

/** Environnement d'exécution : production en prod, développement sinon. */
export function runtimeEnvironment(): "development" | "production" {
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

async function functionEnv(
  projectId: string,
  environment: "development" | "preview" | "production" = runtimeEnvironment(),
): Promise<Record<string, string>> {
  try {
    return await getServerEnv(projectId, environment);
  } catch {
    return {};
  }
}

/** Test depuis le Studio : environnement de développement, identité du propriétaire. */
export async function testFunction(
  owner: string,
  projectId: string,
  functionId: string,
  input: { body?: unknown; query?: Record<string, string> } = {},
): Promise<SandboxResult & { function: BackendFunction }> {
  const fn = await getFunction(owner, projectId, functionId);
  const result = await runFunctionInSandbox(
    fn.code,
    {
      method: fn.method,
      path: fn.path,
      params: {},
      query: input.query ?? {},
      body: input.body ?? null,
      user: { email: owner },
      env: await functionEnv(projectId, "development"),
    },
    { timeoutMs: fn.timeoutMs },
  );
  return { ...result, function: fn };
}

type RuntimeFunction = { fn: BackendFunction; params: Record<string, string> };

async function matchRuntimeFunction(
  projectId: string,
  method: BackendMethod,
  path: string,
): Promise<RuntimeFunction | undefined> {
  const db = await getDb();
  const rows = await db.all<FunctionRow>(
    "SELECT * FROM backend_functions WHERE project_id = ?",
    [projectId],
  );
  for (const row of rows) {
    if (row.method !== method) continue;
    const params = matchPath(row.path, path);
    if (params) return { fn: rowToFunction(row), params };
  }
  return undefined;
}

/** Exécute une fonction matchée par le runtime public. */
export async function executeFunction(
  projectId: string,
  method: BackendMethod,
  path: string,
  request: {
    query: Record<string, string>;
    body: unknown;
    identity?: string | null;
    appIdentity?: AppIdentity | null;
    ip?: string;
  },
): Promise<SandboxResult | undefined> {
  const project = await getProjectById(projectId);
  if (!project) return undefined;
  const match = await matchRuntimeFunction(projectId, method, path);
  if (!match) return undefined;
  const fn = match.fn;

  const deny = (
    status: number,
    error: string,
    message: string,
  ): SandboxResult => ({
    ok: false,
    status,
    body: { error, message },
    logs: [],
    durationMs: 0,
    error: message,
  });

  const identity = request.identity ?? null;
  const appIdentity = request.appIdentity ?? null;
  if (fn.access === "authenticated" && !identity && !appIdentity) {
    return deny(401, "Unauthorized", "Sign in required");
  }
  if (
    fn.access === "authenticated" &&
    !identity &&
    appIdentity &&
    !appIdentity.emailVerified
  ) {
    return deny(
      403,
      "email_not_verified",
      "Confirm your email address to use this function.",
    );
  }
  if (fn.access === "admin") {
    if (!identity) return deny(401, "Unauthorized", "Sign in required");
    if (!(await canWriteProject(identity, project))) {
      return deny(403, "Forbidden", "No access to this function");
    }
  }
  if (fn.requiredRole) {
    const hasRole = appIdentity?.roles.includes(fn.requiredRole) ?? false;
    const ownerBypass = identity
      ? await canWriteProject(identity, project)
      : false;
    if (!hasRole && !ownerBypass) {
      return deny(
        appIdentity || identity ? 403 : 401,
        appIdentity || identity ? "Forbidden" : "Unauthorized",
        `Role "${fn.requiredRole}" required`,
      );
    }
  }

  const ip = request.ip ?? "unknown";
  const perMinute = Number(process.env.APP_RATE_LIMIT ?? 120);
  const limit = await rateLimit(`app-fn:${projectId}:${ip}`, perMinute, 60_000);
  if (!limit.allowed) {
    return {
      ok: false,
      status: 429,
      body: { error: "Too many requests" },
      logs: [],
      durationMs: 0,
      error: "Too many requests",
    };
  }

  const user = appIdentity
    ? { id: appIdentity.id, email: appIdentity.email, roles: appIdentity.roles }
    : identity
      ? { email: identity }
      : null;
  return runFunctionInSandbox(
    fn.code,
    {
      method,
      path,
      params: match.params,
      query: request.query,
      body: request.body,
      user,
      env: await functionEnv(projectId),
    },
    { timeoutMs: fn.timeoutMs },
  );
}
