/**
 * Limitation de tentatives en mémoire (par clé : email, IP…).
 * Suffisant pour un serveur Node unique ; en serverless multi-instances,
 * utiliser un store partagé (Redis / Upstash).
 */
type Entry = { count: number; resetAt: number };

const buckets = new Map<string, Entry>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterMs: 0 };
  }
  entry.count++;
  if (entry.count > limit) {
    return { allowed: false, retryAfterMs: entry.resetAt - now };
  }
  return { allowed: true, retryAfterMs: 0 };
}

/** Remet le compteur à zéro (après une connexion réussie par exemple). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}
