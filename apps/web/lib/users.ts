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
