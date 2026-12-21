import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDatabase } from "./db";

/** Enregistre le compte la première fois qu'on le voit (date d'inscription réelle). */
export function ensureUser(email: string): void {
  getDatabase()
    .prepare("INSERT OR IGNORE INTO users (email, created_at) VALUES (?, ?)")
    .run(email.toLowerCase(), new Date().toISOString());
}

export function getUserCreatedAt(email: string): string | undefined {
  const row = getDatabase()
    .prepare("SELECT created_at FROM users WHERE email = ?")
    .get(email.toLowerCase()) as { created_at: string } | undefined;
  return row?.created_at;
}

export type UserRecord = {
  email: string;
  createdAt: string;
  passwordHash?: string;
  emailVerifiedAt?: string;
};

export function getUser(email: string): UserRecord | undefined {
  const row = getDatabase()
    .prepare(
      "SELECT email, created_at, password_hash, email_verified_at FROM users WHERE email = ?",
    )
    .get(email.toLowerCase()) as
    | {
        email: string;
        created_at: string;
        password_hash: string | null;
        email_verified_at: string | null;
      }
    | undefined;
  if (!row) return undefined;
  return {
    email: row.email,
    createdAt: row.created_at,
    passwordHash: row.password_hash ?? undefined,
    emailVerifiedAt: row.email_verified_at ?? undefined,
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

// ---------- Vérification d'email ----------

export function markEmailVerified(email: string): void {
  const normalized = email.toLowerCase();
  ensureUser(normalized);
  getDatabase()
    .prepare(
      "UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE email = ?",
    )
    .run(new Date().toISOString(), normalized);
}

export function isEmailVerified(email: string): boolean {
  return Boolean(getUser(email)?.emailVerifiedAt);
}

/** Jeton de vérification (24 h, usage unique), stocké haché. */
export function createVerificationToken(email: string): string {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  getDatabase()
    .prepare(
      "INSERT INTO email_verification_tokens (token, owner, expires_at, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(
      hashToken(token),
      email.toLowerCase(),
      new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      now.toISOString(),
    );
  return token;
}

export function verifyEmailToken(token: string): boolean {
  const database = getDatabase();
  const hash = hashToken(token);
  const row = database
    .prepare(
      "SELECT owner, expires_at, used_at FROM email_verification_tokens WHERE token = ?",
    )
    .get(hash) as
    | { owner: string; expires_at: string; used_at: string | null }
    | undefined;
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    return false;
  }
  // Consommation atomique : un seul gagnant même en cas de requêtes simultanées.
  const claimed = database
    .prepare(
      "UPDATE email_verification_tokens SET used_at = ? WHERE token = ? AND used_at IS NULL",
    )
    .run(new Date().toISOString(), hash);
  if (Number(claimed.changes) !== 1) return false;
  markEmailVerified(row.owner);
  return true;
}

// ---------- Réinitialisation du mot de passe ----------

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Jeton de réinitialisation (1 heure, usage unique), stocké HACHÉ.
 * Une nouvelle demande invalide les anciens jetons.
 */
export function createResetToken(email: string): string {
  const database = getDatabase();
  const owner = email.toLowerCase();
  database
    .prepare(
      "UPDATE password_reset_tokens SET used_at = ? WHERE owner = ? AND used_at IS NULL",
    )
    .run(new Date().toISOString(), owner);
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  database
    .prepare(
      "INSERT INTO password_reset_tokens (token, owner, expires_at, hashed, created_at) VALUES (?, ?, ?, 1, ?)",
    )
    .run(
      hashToken(token),
      owner,
      new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      now.toISOString(),
    );
  return token;
}

/**
 * Consomme un jeton de reset et change le mot de passe.
 * Le jeton est réclamé atomiquement AVANT la modification du mot de passe :
 * deux requêtes simultanées avec le même jeton ne peuvent pas réussir toutes les deux.
 */
export async function consumeResetToken(
  token: string,
  newPassword: string,
): Promise<boolean> {
  const database = getDatabase();
  const hash = hashToken(token);
  const row = database
    .prepare(
      "SELECT owner, expires_at, used_at FROM password_reset_tokens WHERE token = ?",
    )
    .get(hash) as
    | { owner: string; expires_at: string; used_at: string | null }
    | undefined;
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    return false;
  }
  const claimed = database
    .prepare(
      "UPDATE password_reset_tokens SET used_at = ? WHERE token = ? AND used_at IS NULL",
    )
    .run(new Date().toISOString(), hash);
  if (Number(claimed.changes) !== 1) return false;
  await setUserPassword(row.owner, newPassword);
  return true;
}
