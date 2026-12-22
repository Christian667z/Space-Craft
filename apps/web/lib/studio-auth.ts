import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb } from "./db";
import { getServerEnv } from "./env-vars";
import { canWriteProject, getProject, getProjectById } from "./projects";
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
  emailVerified: boolean;
  createdAt: string;
};

export type AppIdentity = AppUser;

const SESSION_DAYS = 30;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AppUserRow = {
  id: string;
  project_id: string;
  email: string;
  password_hash: string;
  name: string | null;
  email_verified_at: string | null;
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

/** Révoque toutes les sessions d'un utilisateur (déconnexion globale). */
export async function revokeAppSessions(
  projectId: string,
  userId: string,
): Promise<number> {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM app_sessions WHERE project_id = ? AND app_user_id = ?",
    [projectId, userId],
  );
  return result.changes;
}

/** Variante Studio : vérifie les droits d'écriture du projet. */
export async function revokeAppUserSessions(
  owner: string,
  projectId: string,
  userId: string,
): Promise<number> {
  await requireWrite(owner, projectId);
  return revokeAppSessions(projectId, userId);
}

/**
 * Émet un jeton à usage unique (vérification email ou reset de mot de passe).
 * Les jetons précédents du même type sont invalidés. Le jeton brut n'est
 * jamais stocké (hash SHA-256 uniquement).
 */
async function issueAppToken(
  projectId: string,
  userId: string,
  kind: "verify" | "reset",
  ttlMs: number,
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const db = await getDb();
  await db.run(
    "UPDATE app_auth_tokens SET used_at = ? WHERE app_user_id = ? AND kind = ? AND used_at IS NULL",
    [now.toISOString(), userId, kind],
  );
  await db.run(
    "INSERT INTO app_auth_tokens (token_hash, project_id, app_user_id, kind, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      hashToken(token),
      projectId,
      userId,
      kind,
      new Date(now.getTime() + ttlMs).toISOString(),
      now.toISOString(),
    ],
  );
  return token;
}

/** Consomme atomiquement un jeton ; renvoie l'utilisateur ou null. */
async function consumeAppToken(
  projectId: string,
  token: string,
  kind: "verify" | "reset",
): Promise<string | null> {
  if (!token) return null;
  const db = await getDb();
  const hash = hashToken(token);
  const row = await db.get<{
    app_user_id: string;
    expires_at: string;
    used_at: string | null;
  }>(
    "SELECT app_user_id, expires_at, used_at FROM app_auth_tokens WHERE token_hash = ? AND project_id = ? AND kind = ?",
    [hash, projectId, kind],
  );
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    return null;
  }
  const claimed = await db.run(
    "UPDATE app_auth_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL",
    [new Date().toISOString(), hash],
  );
  return claimed.changes === 1 ? row.app_user_id : null;
}

/**
 * Envoie un email d'auth applicatif si le projet a configuré APP_URL
 * (variable d'environnement du projet). Sinon, rien n'est envoyé et le
 * jeton n'est renvoyé qu'en développement.
 */
async function sendAppAuthEmail(
  projectId: string,
  to: string,
  kind: "verify" | "reset",
  token: string,
): Promise<boolean> {
  try {
    const project = await getProjectById(projectId);
    const env = await getServerEnv(
      projectId,
      process.env.NODE_ENV === "production" ? "production" : "development",
    );
    const base = env.APP_URL?.trim();
    if (!base) return false;
    const url = `${base.replace(/\/$/, "")}/?${kind === "verify" ? "verify_token" : "reset_token"}=${token}`;
    const { sendAppAuthEmail: send } = await import("./email");
    return send(to, { appName: project?.name ?? "your app", kind, url });
  } catch {
    return false;
  }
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
    emailVerified: Boolean(row.email_verified_at),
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
    `INSERT INTO app_users (id, project_id, email, password_hash, name, email_verified_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      email,
      await bcrypt.hash(input.password, 10),
      input.name?.trim().slice(0, 120) || null,
      // Créé depuis le Studio par le propriétaire : email considéré vérifié.
      now,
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
  input: {
    email?: unknown;
    password?: unknown;
    name?: unknown;
    /** Honeypot : un bot remplit ce champ caché, un humain le laisse vide. */
    website?: unknown;
  },
  ip = "unknown",
): Promise<{ status: number; body: unknown }> {
  // Protection anti-inscription automatique : honeypot + limites strictes.
  if (String(input.website ?? "").trim() !== "") {
    return { status: 400, body: { error: "Invalid request" } };
  }
  const limited = await rateLimit(`app-signup:${projectId}:${ip}`, 5, 60_000);
  if (!limited.allowed) {
    return { status: 429, body: { error: "Too many requests" } };
  }
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  if (!EMAIL_PATTERN.test(email) || email.length > 320) {
    return { status: 400, body: { error: "A valid email is required" } };
  }
  const perEmail = await rateLimit(`app-signup-email:${projectId}:${email}`, 3, 60 * 60 * 1000);
  if (!perEmail.allowed) {
    return { status: 429, body: { error: "Too many requests" } };
  }
  if (password.length < 8 || password.length > 200) {
    return {
      status: 400,
      body: { error: "Password must be 8-200 characters" },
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
  const verifyToken = await issueAppToken(projectId, id, "verify", VERIFY_TTL_MS);
  const emailSent = await sendAppAuthEmail(projectId, email, "verify", verifyToken);
  const token = await createSession(projectId, id);
  const user = await database.get<AppUserRow>(
    "SELECT * FROM app_users WHERE id = ?",
    [id],
  );
  return {
    status: 201,
    body: {
      token,
      user: user ? await rowToUser(user) : { id, email, roles: [], emailVerified: false },
      emailSent,
      // Jamais en production : permet de tester sans service d'email.
      verificationToken:
        process.env.NODE_ENV !== "production" && !emailSent
          ? verifyToken
          : undefined,
    },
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
  const payload = (body ?? {}) as Record<string, unknown>;

  if (action === "signup" && method === "POST") {
    return appSignup(projectId, payload, ip);
  }
  if (action === "login" && method === "POST") {
    return appLogin(projectId, payload, ip);
  }
  if (action === "logout" && method === "POST") {
    await appLogout(projectId, token);
    return { status: 200, body: { ok: true } };
  }
  if (action === "logout-all" && method === "POST") {
    const user = await resolveAppSession(projectId, token);
    if (!user) return { status: 401, body: { error: "Unauthorized" } };
    const revoked = await revokeAppSessions(projectId, user.id);
    return { status: 200, body: { ok: true, revoked } };
  }
  if (action === "me" && method === "GET") {
    const user = await resolveAppSession(projectId, token);
    return user
      ? { status: 200, body: { user } }
      : { status: 401, body: { error: "Unauthorized" } };
  }
  if (action === "verify-email" && method === "POST") {
    const userId = await consumeAppToken(
      projectId,
      String(payload.token ?? ""),
      "verify",
    );
    if (!userId) {
      return { status: 400, body: { error: "Invalid or expired token" } };
    }
    const db = await getDb();
    const now = new Date().toISOString();
    await db.run(
      "UPDATE app_users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ? AND project_id = ?",
      [now, now, userId, projectId],
    );
    return { status: 200, body: { ok: true } };
  }
  if (action === "resend-verification" && method === "POST") {
    const limited = await rateLimit(
      `app-verify:${projectId}:${ip}`,
      5,
      10 * 60_000,
    );
    if (!limited.allowed) {
      return { status: 429, body: { error: "Too many requests" } };
    }
    const email = String(payload.email ?? "").trim().toLowerCase();
    const db = await getDb();
    const row =
      email && EMAIL_PATTERN.test(email)
        ? await db.get<AppUserRow>(
            "SELECT * FROM app_users WHERE project_id = ? AND email = ?",
            [projectId, email],
          )
        : undefined;
    if (row && !row.email_verified_at) {
      const verifyToken = await issueAppToken(
        projectId,
        row.id,
        "verify",
        VERIFY_TTL_MS,
      );
      const emailSent = await sendAppAuthEmail(
        projectId,
        email,
        "verify",
        verifyToken,
      );
      return {
        status: 200,
        body: {
          ok: true,
          emailSent,
          verificationToken:
            process.env.NODE_ENV !== "production" && !emailSent
              ? verifyToken
              : undefined,
        },
      };
    }
    // Réponse identique si le compte n'existe pas (pas d'énumération).
    return { status: 200, body: { ok: true } };
  }
  if (action === "forgot-password" && method === "POST") {
    const limited = await rateLimit(
      `app-forgot:${projectId}:${ip}`,
      5,
      10 * 60_000,
    );
    if (!limited.allowed) {
      return { status: 429, body: { error: "Too many requests" } };
    }
    const email = String(payload.email ?? "").trim().toLowerCase();
    if (email && EMAIL_PATTERN.test(email)) {
      const perEmail = await rateLimit(
        `app-forgot-email:${projectId}:${email}`,
        3,
        15 * 60_000,
      );
      if (!perEmail.allowed) {
        return { status: 429, body: { error: "Too many requests" } };
      }
      const db = await getDb();
      const row = await db.get<AppUserRow>(
        "SELECT * FROM app_users WHERE project_id = ? AND email = ?",
        [projectId, email],
      );
      if (row) {
        const resetToken = await issueAppToken(
          projectId,
          row.id,
          "reset",
          RESET_TTL_MS,
        );
        const emailSent = await sendAppAuthEmail(
          projectId,
          email,
          "reset",
          resetToken,
        );
        return {
          status: 200,
          body: {
            ok: true,
            emailSent,
            // Jamais en production : permet d'intégrer l'UI sans email.
            resetToken:
              process.env.NODE_ENV !== "production" && !emailSent
                ? resetToken
                : undefined,
          },
        };
      }
    }
    return { status: 200, body: { ok: true } };
  }
  if (action === "reset-password" && method === "POST") {
    const password = String(payload.password ?? "");
    if (password.length < 8 || password.length > 200) {
      return {
        status: 400,
        body: { error: "Password must be 8-200 characters" },
      };
    }
    const userId = await consumeAppToken(
      projectId,
      String(payload.token ?? ""),
      "reset",
    );
    if (!userId) {
      return { status: 400, body: { error: "Invalid or expired token" } };
    }
    const db = await getDb();
    const now = new Date().toISOString();
    await db.run(
      "UPDATE app_users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ? AND project_id = ?",
      [await bcrypt.hash(password, 10), now, now, userId, projectId],
    );
    // Révocation globale : toutes les sessions existantes sont invalidées.
    await revokeAppSessions(projectId, userId);
    return { status: 200, body: { ok: true } };
  }
  return { status: 404, body: { error: "Auth endpoint not found" } };
}
