import { getDatabase } from "./db";

/**
 * Limitation de tentatives PERSISTÉE en base (table rate_limits) :
 * partagée entre instances et conservée entre redémarrages, contrairement
 * à une Map en mémoire. En production PostgreSQL, la même logique s'applique
 * (ou un store Redis/Upstash pour de très gros volumes).
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterMs: number } {
  const database = getDatabase();
  const now = Date.now();
  database
    .prepare(
      `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at < ? THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at < ? THEN ? ELSE rate_limits.reset_at END`,
    )
    .run(key, now + windowMs, now, now, now + windowMs);

  const row = database
    .prepare("SELECT count, reset_at FROM rate_limits WHERE key = ?")
    .get(key) as { count: number; reset_at: number };
  if (Number(row.count) > limit) {
    return { allowed: false, retryAfterMs: Number(row.reset_at) - now };
  }
  return { allowed: true, retryAfterMs: 0 };
}

/** Remet le compteur à zéro (après une connexion réussie par exemple). */
export function resetRateLimit(key: string): void {
  getDatabase().prepare("DELETE FROM rate_limits WHERE key = ?").run(key);
}
