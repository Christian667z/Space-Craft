import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDatabase } from "./db";

/** Enregistre le compte la première fois qu'on le voit (date d'inscription réelle). */
export function ensureUser(email: string): void {
  getDatabase()
    .prepare("INSERT OR IGNORE INTO users (email, created_at) VALUES (?, ?)")
    .run(email, new Date().toISOString());
}

export function getUserCreatedAt(email: string): string | undefined {
  const row = getDatabase()
    .prepare("SELECT created_at FROM users WHERE email = ?")
    .get(email) as { created_at: string } | undefined;
  return row?.created_at;
}

export type UserRecord = {
  email: string;
  createdAt: string;
  passwordHash?: string;
};

export function getUser(email: string): UserRecord | undefined {
  const row = getDatabase()
    .prepare("SELECT email, created_at, password_hash FROM users WHERE email = ?")
    .get(email.toLowerCase()) as
    | { email: string; created_at: string; password_hash: string | null }
    | undefined;
  if (!row) return undefined;
  return {
    email: row.email,
    createdAt: row.created_at,
    passwordHash: row.password_hash ?? undefined,
  };
}

/** Hash bcrypt uniquement - le mot de passe en clair n'est jamais stocké. */
export async function setUserPassword(
  email: string,
  password: string,
): Promise<void> {
  const normalized = email.toLowerCase();
  ensureUser(normalized);
  const hash = await bcrypt.hash(password, 12);
  getDatabase()
    .prepare("UPDATE users SET password_hash = ? WHERE email = ?")
    .run(hash, normalized);
}

export async function verifyPassword(
  email: string,
  password: string,
): Promise<boolean> {
  const user = getUser(email);
  if (!user?.passwordHash) return false;
  return bcrypt.compare(password, user.passwordHash);
}

export function hasPassword(email: string): boolean {
  return Boolean(getUser(email)?.passwordHash);
}

/** Jeton de réinitialisation (1 heure, usage unique). */
export function createResetToken(email: string): string {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  getDatabase()
    .prepare(
      "INSERT INTO password_reset_tokens (token, owner, expires_at, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(
      token,
      email.toLowerCase(),
      new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      now.toISOString(),
    );
  return token;
}

export async function consumeResetToken(
  token: string,
  newPassword: string,
): Promise<boolean> {
  const database = getDatabase();
  const row = database
    .prepare(
      "SELECT owner, expires_at, used_at FROM password_reset_tokens WHERE token = ?",
    )
    .get(token) as
    | { owner: string; expires_at: string; used_at: string | null }
    | undefined;
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    return false;
  }
  await setUserPassword(row.owner, newPassword);
  database
    .prepare("UPDATE password_reset_tokens SET used_at = ? WHERE token = ?")
    .run(new Date().toISOString(), token);
  return true;
}
