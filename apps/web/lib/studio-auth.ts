import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb } from "./db";
import { canWriteProject, getProject } from "./projects";
import { rateLimit } from "./rate-limit";
import { StudioError } from "./studio-database";

/**
 * Authentication Builder : identités propres aux applications créées avec
 * Space Craft (indépendantes des comptes de la plateforme), sessions par
 * jeton porteur, rôles par application.
 */

export type AppRole = { id: string; name: string; createdAt: string };

export type AppUser = {
  id: string;
  email: string;
  name?: string;
  roles: string[];
  createdAt: string;
};

export type AppIdentity = AppUser;

const SESSION_DAYS = 30;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AppUserRow = {
  id: string;
  project_id: string;
  email: string;
  password_hash: string;
  name: string | null;
  created_at: string;
  updated_at: string;
};

type RoleRow = { id: string; project_id: string; name: string; created_at: string };

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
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

async function userRoles(userId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.all<{ name: string }>(
    `SELECT r.name FROM app_user_roles ur
     JOIN app_roles r ON r.id = ur.role_id
     WHERE ur.app_user_id = ? ORDER BY r.name`,
    [userId],
  );
  return rows.map((row) => row.name);
}

async function rowToUser(row: AppUserRow): Promise<AppUser> {
  return {
    id: row.id,
    email: row.email,
    name: row.name ?? undefined,
    roles: await userRoles(row.id),
    createdAt: row.created_at,
  };
}

function rowToRole(row: RoleRow): AppRole {
  return { id: row.id, name: row.name, createdAt: row.created_at };
}

// ---------- Gestion (Studio, propriétaire du projet) ----------

export async function listAppUsers(
  owner: string,
  projectId: string,
): Promise<AppUser[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<AppUserRow>(
    "SELECT * FROM app_users WHERE project_id = ? ORDER BY created_at ASC",
    [projectId],
  );
  const users: AppUser[] = [];
  for (const row of rows) users.push(await rowToUser(row));
  return users;
}

export async function createAppUser(
  owner: string,
  projectId: string,
  input: { email: string; password: string; name?: string; roleIds?: string[] },
): Promise<AppUser> {
  await requireWrite(owner, projectId);
  const email = String(input.email ?? "").trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new StudioError("A valid email is required", "invalid");
  }
  if (!input.password || input.password.length < 8) {
    throw new StudioError("Password must be at least 8 characters", "invalid");
  }
  const db = await getDb();
  const exists = await db.get(
    "SELECT id FROM app_users WHERE project_id = ? AND email = ?",
    [projectId, email],
  );
  if (exists) throw new StudioError("This email already has an account", "conflict");

  const now = new Date().toISOString();
  const id = newId("appuser");
  await db.run(
    `INSERT INTO app_users (id, project_id, email, password_hash, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      email,
      await bcrypt.hash(input.password, 10),
      input.name?.trim().slice(0, 120) || null,
      now,
      now,
    ],
  );
  if (input.roleIds?.length) {
    await setAppUserRoles(owner, projectId, id, input.roleIds);
  }
  const row = await db.get<AppUserRow>("SELECT * FROM app_users WHERE id = ?", [id]);
  if (!row) throw new StudioError("App user not found", "not_found");
  return rowToUser(row);
}

export async function setAppUserRoles(
  owner: string,
  projectId: string,
  userId: string,
  roleIds: string[],
): Promise<AppUser> {
  await requireWrite(owner, projectId);
  const database = await getDb();
  const user = await database.get<AppUserRow>(
    "SELECT * FROM app_users WHERE id = ? AND project_id = ?",
    [userId, projectId],
  );
  if (!user) throw new StudioError("App user not found", "not_found");
  const valid = await database.all<{ id: string }>(
    "SELECT id FROM app_roles WHERE project_id = ?",
    [projectId],
  );
  const allowed = new Set(valid.map((role) => role.id));
  const clean = [...new Set(roleIds)].filter((id) => allowed.has(id));
  await database.run("DELETE FROM app_user_roles WHERE app_user_id = ?", [userId]);
  for (const roleId of clean) {
    await database.run(
      "INSERT INTO app_user_roles (app_user_id, role_id) VALUES (?, ?)",
      [userId, roleId],
    );
  }
  return rowToUser(user);
}

export async function deleteAppUser(
  owner: string,
  projectId: string,
  userId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const database = await getDb();
  await database.run(
    "DELETE FROM app_sessions WHERE app_user_id = ? AND project_id = ?",
    [userId, projectId],
  );
  await database.run("DELETE FROM app_user_roles WHERE app_user_id = ?", [userId]);
  const result = await database.run(
    "DELETE FROM app_users WHERE id = ? AND project_id = ?",
    [userId, projectId],
  );
  return result.changes > 0;
}

export async function listAppRoles(
  owner: string,
  projectId: string,
): Promise<AppRole[]> {
  if (!(await getProject(owner, projectId))) {
    throw new StudioError("Project not found", "not_found");
  }
  const db = await getDb();
  const rows = await db.all<RoleRow>(
    "SELECT * FROM app_roles WHERE project_id = ? ORDER BY name",
    [projectId],
  );
  return rows.map(rowToRole);
}

export async function createAppRole(
  owner: string,
  projectId: string,
  name: string,
): Promise<AppRole> {
  await requireWrite(owner, projectId);
  const clean = name.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_-]{1,39}$/.test(clean)) {
    throw new StudioError(
      "Role name must be 2-40 characters (lowercase letters, digits, _ or -)",
      "invalid",
    );
  }
  const database = await getDb();
  const exists = await database.get(
    "SELECT id FROM app_roles WHERE project_id = ? AND name = ?",
    [projectId, clean],
  );
  if (exists) throw new StudioError("This role already exists", "conflict");
  const id = newId("role");
  await database.run(
    "INSERT INTO app_roles (id, project_id, name, created_at) VALUES (?, ?, ?, ?)",
    [id, projectId, clean, new Date().toISOString()],
  );
  const row = await database.get<RoleRow>("SELECT * FROM app_roles WHERE id = ?", [id]);
  if (!row) throw new StudioError("Role not found", "not_found");
  return rowToRole(row);
}

export async function deleteAppRole(
  owner: string,
  projectId: string,
  roleId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const database = await getDb();
  await database.run("DELETE FROM app_user_roles WHERE role_id = ?", [roleId]);
  const result = await database.run(
    "DELETE FROM app_roles WHERE id = ? AND project_id = ?",
    [roleId, projectId],
  );
  return result.changes > 0;
}

// ---------- Runtime de l'application (public) ----------

async function createSession(projectId: string, userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const db = await getDb();
  await db.run(
    "INSERT INTO app_sessions (token_hash, project_id, app_user_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    [hashToken(token), projectId, userId, expiresAt, now.toISOString()],
  );
  return token;
}

export async function resolveAppSession(
  projectId: string,
  token: string | null | undefined,
): Promise<AppIdentity | null> {
  if (!token) return null;
  const database = await getDb();
  const session = await database.get<{
    app_user_id: string;
    expires_at: string;
  }>("SELECT * FROM app_sessions WHERE token_hash = ? AND project_id = ?", [
    hashToken(token),
    projectId,
  ]);
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await database.run("DELETE FROM app_sessions WHERE token_hash = ?", [
      hashToken(token),
    ]);
    return null;
  }
  const row = await database.get<AppUserRow>(
    "SELECT * FROM app_users WHERE id = ? AND project_id = ?",
    [session.app_user_id, projectId],
  );
  return row ? rowToUser(row) : null;
}

export async function appSignup(
  projectId: string,
  input: { email?: unknown; password?: unknown; name?: unknown },
  ip = "unknown",
): Promise<{ status: number; body: unknown }> {
  const limited = await rateLimit(`app-auth:${projectId}:${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return { status: 429, body: { error: "Too many requests" } };
  }
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  if (!EMAIL_PATTERN.test(email)) {
    return { status: 400, body: { error: "A valid email is required" } };
  }
  if (password.length < 8) {
    return {
      status: 400,
      body: { error: "Password must be at least 8 characters" },
    };
  }
  const database = await getDb();
  const exists = await database.get(
    "SELECT id FROM app_users WHERE project_id = ? AND email = ?",
    [projectId, email],
  );
  if (exists) {
    return { status: 409, body: { error: "This email already has an account" } };
  }
  const now = new Date().toISOString();
  const id = newId("appuser");
  await database.run(
    `INSERT INTO app_users (id, project_id, email, password_hash, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      email,
      await bcrypt.hash(password, 10),
      String(input.name ?? "").trim().slice(0, 120) || null,
      now,
      now,
    ],
  );
  const token = await createSession(projectId, id);
  return {
    status: 201,
    body: { token, user: { id, email, roles: [] } },
  };
}

export async function appLogin(
  projectId: string,
  input: { email?: unknown; password?: unknown },
  ip = "unknown",
): Promise<{ status: number; body: unknown }> {
  const limited = await rateLimit(`app-auth:${projectId}:${ip}`, 20, 60_000);
  if (!limited.allowed) {
    return { status: 429, body: { error: "Too many requests" } };
  }
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  const database = await getDb();
  const row = await database.get<AppUserRow>(
    "SELECT * FROM app_users WHERE project_id = ? AND email = ?",
    [projectId, email],
  );
  // Message générique : ne révèle pas si l'email existe.
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    return { status: 401, body: { error: "Invalid email or password" } };
  }
  const token = await createSession(projectId, row.id);
  const user = await rowToUser(row);
  return { status: 200, body: { token, user } };
}

export async function appLogout(
  projectId: string,
  token: string | null | undefined,
): Promise<void> {
  if (!token) return;
  const db = await getDb();
  await db.run(
    "DELETE FROM app_sessions WHERE token_hash = ? AND project_id = ?",
    [hashToken(token), projectId],
  );
}

/** Point d'entrée des endpoints intégrés /auth/* du runtime. */
export async function handleAuthRuntime(
  projectId: string,
  segments: string[],
  method: string,
  body: unknown,
  token: string | null,
  ip = "unknown",
): Promise<{ status: number; body: unknown } | undefined> {
  if (segments[0] !== "auth") return undefined;
  const action = segments[1];
  if (segments.length !== 2) return undefined;

  if (action === "signup" && method === "POST") {
    return appSignup(projectId, (body ?? {}) as Record<string, unknown>, ip);
  }
  if (action === "login" && method === "POST") {
    return appLogin(projectId, (body ?? {}) as Record<string, unknown>, ip);
  }
  if (action === "logout" && method === "POST") {
    await appLogout(projectId, token);
    return { status: 200, body: { ok: true } };
  }
  if (action === "me" && method === "GET") {
    const user = await resolveAppSession(projectId, token);
    return user
      ? { status: 200, body: { user } }
      : { status: 401, body: { error: "Unauthorized" } };
  }
  return { status: 404, body: { error: "Auth endpoint not found" } };
}
