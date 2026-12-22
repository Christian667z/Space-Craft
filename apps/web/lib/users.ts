import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb } from "./db";

/** Enregistre le compte la première fois qu'on le voit (date d'inscription réelle). */
export async function ensureUser(email: string): Promise<void> {
  const db = await getDb();
  await db.run(
    "INSERT INTO users (email, created_at) VALUES (?, ?) ON CONFLICT(email) DO NOTHING",
    [email.toLowerCase(), new Date().toISOString()],
  );
}

export async function getUserCreatedAt(email: string): Promise<string | undefined> {
  const db = await getDb();
  const row = await db.get<{ created_at: string }>(
    "SELECT created_at FROM users WHERE email = ?",
    [email.toLowerCase()],
  );
  return row?.created_at;
}

export type UserRecord = {
  email: string;
  createdAt: string;
  passwordHash?: string;
  emailVerifiedAt?: string;
};

export async function getUser(email: string): Promise<UserRecord | undefined> {
  const db = await getDb();
  const row = await db.get<{
    email: string;
    created_at: string;
    password_hash: string | null;
    email_verified_at: string | null;
  }>(
    "SELECT email, created_at, password_hash, email_verified_at FROM users WHERE email = ?",
    [email.toLowerCase()],
  );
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
  await ensureUser(normalized);
  const hash = await bcrypt.hash(password, 12);
  const db = await getDb();
  await db.run("UPDATE users SET password_hash = ? WHERE email = ?", [
    hash,
    normalized,
  ]);
}

export async function verifyPassword(
  email: string,
  password: string,
): Promise<boolean> {
  const user = await getUser(email);
  if (!user?.passwordHash) return false;
  return bcrypt.compare(password, user.passwordHash);
}

export async function hasPassword(email: string): Promise<boolean> {
  return Boolean((await getUser(email))?.passwordHash);
}

// ---------- Vérification d'email ----------

export async function markEmailVerified(email: string): Promise<void> {
  const normalized = email.toLowerCase();
  await ensureUser(normalized);
  const db = await getDb();
  await db.run(
    "UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE email = ?",
    [new Date().toISOString(), normalized],
  );
}

export async function isEmailVerified(email: string): Promise<boolean> {
  return Boolean((await getUser(email))?.emailVerifiedAt);
}

/** Jeton de vérification (24 h, usage unique), stocké haché. */
export async function createVerificationToken(email: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const db = await getDb();
  await db.run(
    "INSERT INTO email_verification_tokens (token, owner, expires_at, created_at) VALUES (?, ?, ?, ?)",
    [
      hashToken(token),
      email.toLowerCase(),
      new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      now.toISOString(),
    ],
  );
  return token;
}

export async function verifyEmailToken(token: string): Promise<boolean> {
  const db = await getDb();
  const hash = hashToken(token);
  const row = await db.get<{
    owner: string;
    expires_at: string;
    used_at: string | null;
  }>(
    "SELECT owner, expires_at, used_at FROM email_verification_tokens WHERE token = ?",
    [hash],
  );
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    return false;
  }
  // Consommation atomique : un seul gagnant même en cas de requêtes simultanées.
  const claimed = await db.run(
    "UPDATE email_verification_tokens SET used_at = ? WHERE token = ? AND used_at IS NULL",
    [new Date().toISOString(), hash],
  );
  if (claimed.changes !== 1) return false;
  await markEmailVerified(row.owner);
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
export async function createResetToken(email: string): Promise<string> {
  const db = await getDb();
  const owner = email.toLowerCase();
  await db.run(
    "UPDATE password_reset_tokens SET used_at = ? WHERE owner = ? AND used_at IS NULL",
    [new Date().toISOString(), owner],
  );
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  await db.run(
    "INSERT INTO password_reset_tokens (token, owner, expires_at, hashed, created_at) VALUES (?, ?, ?, 1, ?)",
    [
      hashToken(token),
      owner,
      new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      now.toISOString(),
    ],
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
  const db = await getDb();
  const hash = hashToken(token);
  const row = await db.get<{
    owner: string;
    expires_at: string;
    used_at: string | null;
  }>(
    "SELECT owner, expires_at, used_at FROM password_reset_tokens WHERE token = ?",
    [hash],
  );
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) {
    return false;
  }
  const claimed = await db.run(
    "UPDATE password_reset_tokens SET used_at = ? WHERE token = ? AND used_at IS NULL",
    [new Date().toISOString(), hash],
  );
  if (claimed.changes !== 1) return false;
  await setUserPassword(row.owner, newPassword);
  return true;
}
