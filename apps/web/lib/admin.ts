import { getDatabase } from "./db";

export type AdminRole = "super_admin" | "moderator" | "support";

/** Rôle admin effectif : table admin_roles, sinon ADMIN_EMAILS = super_admin. */
export function getAdminRole(
  owner: string | null | undefined,
): AdminRole | null {
  if (!owner) return null;
  const row = getDatabase()
    .prepare("SELECT role FROM admin_roles WHERE owner = ?")
    .get(owner) as { role: AdminRole } | undefined;
  if (row) return row.role;
  const envEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return envEmails.includes(owner.toLowerCase()) ? "super_admin" : null;
}

export function isAdmin(owner: string | null | undefined): boolean {
  return getAdminRole(owner) !== null;
}

/** Modération du marketplace : super_admin ou moderator. */
export function canModerate(owner: string | null | undefined): boolean {
  const role = getAdminRole(owner);
  return role === "super_admin" || role === "moderator";
}

/** Opérations financières (payouts, remboursements) : super_admin uniquement. */
export function canManageFinance(owner: string | null | undefined): boolean {
  return getAdminRole(owner) === "super_admin";
}

export function setAdminRole(owner: string, role: AdminRole | null): void {
  const database = getDatabase();
  if (!role) {
    database.prepare("DELETE FROM admin_roles WHERE owner = ?").run(owner);
    return;
  }
  database
    .prepare(
      `INSERT INTO admin_roles (owner, role, created_at) VALUES (?, ?, ?)
       ON CONFLICT(owner) DO UPDATE SET role = excluded.role`,
    )
    .run(owner, role, new Date().toISOString());
}

export function logAdminAction(
  admin: string,
  action: string,
  target?: string,
  details?: string,
): void {
  getDatabase()
    .prepare(
      "INSERT INTO admin_audit_logs (id, admin, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      `log_${Math.random().toString(36).slice(2, 10)}`,
      admin,
      action,
      target ?? null,
      details ?? null,
      new Date().toISOString(),
    );
}

export type KnownUser = {
  email: string;
  lastSeen: string;
  planId: string;
  projectCount: number;
  adminRole: AdminRole | null;
};

/** Utilisateurs connus de la plateforme (agrégés depuis les tables existantes). */
export function listKnownUsers(): KnownUser[] {
  const database = getDatabase();
  const rows = database
    .prepare(
      `SELECT email, MAX(last) AS last_seen FROM (
        SELECT owner AS email, updated_at AS last FROM projects
        UNION ALL SELECT owner, updated_at FROM subscriptions
        UNION ALL SELECT owner, updated_at FROM transactions
        UNION ALL SELECT creator, updated_at FROM templates
        UNION ALL SELECT owner, created_at FROM purchases
        UNION ALL SELECT member, created_at FROM organization_members
        UNION ALL SELECT owner, updated_at FROM profiles
      ) GROUP BY email ORDER BY last_seen DESC LIMIT 200`,
    )
    .all() as Array<{ email: string; last_seen: string }>;
  return rows.map((row) => {
    const subscription = database
      .prepare(
        "SELECT plan_id FROM subscriptions WHERE owner = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      )
      .get(row.email) as { plan_id: string } | undefined;
    const projects = database
      .prepare("SELECT COUNT(*) AS n FROM projects WHERE owner = ?")
      .get(row.email) as { n: number };
    return {
      email: row.email,
      lastSeen: row.last_seen,
      planId: subscription?.plan_id ?? "free",
      projectCount: Number(projects.n),
      adminRole: getAdminRole(row.email),
    };
  });
}

export type AuditLog = {
  id: string;
  admin: string;
  action: string;
  target?: string;
  details?: string;
  createdAt: string;
};

export function listAuditLogs(limit = 50): AuditLog[] {
  const rows = getDatabase()
    .prepare(
      "SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?",
    )
    .all(limit) as Array<{
    id: string;
    admin: string;
    action: string;
    target: string | null;
    details: string | null;
    created_at: string;
  }>;
  return rows.map((row) => ({
    id: row.id,
    admin: row.admin,
    action: row.action,
    target: row.target ?? undefined,
    details: row.details ?? undefined,
    createdAt: row.created_at,
  }));
}
