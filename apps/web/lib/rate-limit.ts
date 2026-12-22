import { getDb } from "./db";

/**
 * Limitation de tentatives PERSISTÉE en base (table rate_limits) :
 * partagée entre instances et conservée entre redémarrages, contrairement
 * à une Map en mémoire. Fonctionne sur SQLite et PostgreSQL.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const db = await getDb();
  const now = Date.now();
  await db.run(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at < ? THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at < ? THEN ? ELSE rate_limits.reset_at END`,
    [key, now + windowMs, now, now, now + windowMs],
  );

  const row = await db.get<{ count: number; reset_at: number }>(
    "SELECT count, reset_at FROM rate_limits WHERE key = ?",
    [key],
  );
  if (row && Number(row.count) > limit) {
    return { allowed: false, retryAfterMs: Number(row.reset_at) - now };
  }
  return { allowed: true, retryAfterMs: 0 };
}

/** Remet le compteur à zéro (après une connexion réussie par exemple). */
export async function resetRateLimit(key: string): Promise<void> {
  const db = await getDb();
  await db.run("DELETE FROM rate_limits WHERE key = ?", [key]);
}
