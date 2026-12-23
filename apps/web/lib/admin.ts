import { getDb } from "./db";

export type AdminRole = "super_admin" | "moderator" | "support";

/** Rôle admin effectif : table admin_roles, sinon ADMIN_EMAILS = super_admin. */
export async function getAdminRole(
  owner: string | null | undefined,
): Promise<AdminRole | null> {
  if (!owner) return null;
  const db = await getDb();
  const row = await db.get<{ role: AdminRole }>(
    "SELECT role FROM admin_roles WHERE owner = ?",
    [owner],
  );
  if (row) return row.role;
  const envEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return envEmails.includes(owner.toLowerCase()) ? "super_admin" : null;
}

export async function isAdmin(
  owner: string | null | undefined,
): Promise<boolean> {
  return (await getAdminRole(owner)) !== null;
}

/** Modération du marketplace : super_admin ou moderator. */
export async function canModerate(
  owner: string | null | undefined,
): Promise<boolean> {
  const role = await getAdminRole(owner);
  return role === "super_admin" || role === "moderator";
}

/** Opérations financières (payouts, remboursements) : super_admin uniquement. */
export async function canManageFinance(
  owner: string | null | undefined,
): Promise<boolean> {
  return (await getAdminRole(owner)) === "super_admin";
}

export async function setAdminRole(
  owner: string,
  role: AdminRole | null,
): Promise<void> {
  const db = await getDb();
  if (!role) {
    await db.run("DELETE FROM admin_roles WHERE owner = ?", [owner]);
    return;
  }
  await db.run(
    `INSERT INTO admin_roles (owner, role, created_at) VALUES (?, ?, ?)
     ON CONFLICT(owner) DO UPDATE SET role = excluded.role`,
    [owner, role, new Date().toISOString()],
  );
}

export async function logAdminAction(
  admin: string,
  action: string,
  target?: string,
  details?: string,
): Promise<void> {
  const db = await getDb();
  await db.run(
    "INSERT INTO admin_audit_logs (id, admin, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      `log_${Math.random().toString(36).slice(2, 10)}`,
      admin,
      action,
      target ?? null,
      details ?? null,
      new Date().toISOString(),
    ],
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
export async function listKnownUsers(): Promise<KnownUser[]> {
  const db = await getDb();
  const rows = await db.all<{ email: string; last_seen: string }>(
    `SELECT email, MAX(last) AS last_seen FROM (
      SELECT owner AS email, updated_at AS last FROM projects
      UNION ALL SELECT owner, updated_at FROM subscriptions
      UNION ALL SELECT owner, updated_at FROM transactions
      UNION ALL SELECT creator, updated_at FROM templates
      UNION ALL SELECT owner, created_at FROM purchases
      UNION ALL SELECT member, created_at FROM organization_members
      UNION ALL SELECT owner, updated_at FROM profiles
    ) GROUP BY email ORDER BY last_seen DESC LIMIT 200`,
  );
  const result: KnownUser[] = [];
  for (const row of rows) {
    const subscription = await db.get<{ plan_id: string }>(
      "SELECT plan_id FROM subscriptions WHERE owner = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
      [row.email],
    );
    const projects = await db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM projects WHERE owner = ?",
      [row.email],
    );
    result.push({
      email: row.email,
      lastSeen: row.last_seen,
      planId: subscription?.plan_id ?? "free",
      projectCount: Number(projects?.n ?? 0),
      adminRole: await getAdminRole(row.email),
    });
  }
  return result;
}

export type AuditLog = {
  id: string;
  admin: string;
  action: string;
  target?: string;
  details?: string;
  createdAt: string;
};

export async function listAuditLogs(limit = 50): Promise<AuditLog[]> {
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    admin: string;
    action: string;
    target: string | null;
    details: string | null;
    created_at: string;
  }>("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?", [limit]);
  return rows.map((row) => ({
    id: row.id,
    admin: row.admin,
    action: row.action,
    target: row.target ?? undefined,
    details: row.details ?? undefined,
    createdAt: row.created_at,
  }));
}

/** Métriques réelles de la plateforme (aucune valeur simulée). */
export type AdminStats = {
  users: number;
  profiles: number;
  projects: number;
  publishedSites: number;
  deployments: number;
  templates: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    draft: number;
  };
  purchases: number;
  transactions: number;
  revenueCompleted: number;
  subscriptionsActive: number;
  payoutsRequested: number;
  payoutsRequestedAmount: number;
  auditEvents: number;
  studio: {
    tables: number;
    records: number;
    backendRoutes: number;
    appUsers: number;
    workflows: number;
  };
};

export async function getAdminStats(): Promise<AdminStats> {
  const db = await getDb();
  const count = async (sql: string): Promise<number> => {
    const row = await db.get<{ n: number }>(sql);
    return Number(row?.n ?? 0);
  };
  const sum = async (sql: string): Promise<number> => {
    const row = await db.get<{ s: number | null }>(sql);
    return Number(row?.s ?? 0);
  };

  const [
    users,
    profiles,
    projects,
    publishedSites,
    deployments,
    templates,
    pending,
    approved,
    rejected,
    draft,
    purchases,
    transactions,
    revenueCompleted,
    subscriptionsActive,
    payoutsRequested,
    payoutsRequestedAmount,
    auditEvents,
    studioTables,
    studioRecords,
    backendRoutes,
    appUsers,
    workflows,
  ] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM users"),
    count("SELECT COUNT(*) AS n FROM profiles"),
    count("SELECT COUNT(*) AS n FROM projects"),
    count("SELECT COUNT(*) AS n FROM published_sites"),
    count("SELECT COUNT(*) AS n FROM deployments"),
    count("SELECT COUNT(*) AS n FROM templates"),
    count("SELECT COUNT(*) AS n FROM templates WHERE status = 'pending'"),
    count("SELECT COUNT(*) AS n FROM templates WHERE status = 'approved'"),
    count("SELECT COUNT(*) AS n FROM templates WHERE status = 'rejected'"),
    count("SELECT COUNT(*) AS n FROM templates WHERE status = 'draft'"),
    count("SELECT COUNT(*) AS n FROM purchases"),
    count("SELECT COUNT(*) AS n FROM transactions"),
    sum("SELECT SUM(amount) AS s FROM transactions WHERE status = 'completed'"),
    count("SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active'"),
    count("SELECT COUNT(*) AS n FROM payouts WHERE status = 'requested'"),
    sum("SELECT SUM(amount) AS s FROM payouts WHERE status = 'requested'"),
    count("SELECT COUNT(*) AS n FROM admin_audit_logs"),
    count("SELECT COUNT(*) AS n FROM studio_tables"),
    count("SELECT COUNT(*) AS n FROM studio_records"),
    count("SELECT COUNT(*) AS n FROM backend_routes"),
    count("SELECT COUNT(*) AS n FROM app_users"),
    count("SELECT COUNT(*) AS n FROM automation_workflows"),
  ]);

  return {
    users,
    profiles,
    projects,
    publishedSites,
    deployments,
    templates: { total: templates, pending, approved, rejected, draft },
    purchases,
    transactions,
    revenueCompleted,
    subscriptionsActive,
    payoutsRequested,
    payoutsRequestedAmount,
    auditEvents,
    studio: {
      tables: studioTables,
      records: studioRecords,
      backendRoutes,
      appUsers,
      workflows,
    },
  };
}
