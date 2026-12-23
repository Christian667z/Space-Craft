import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import {
  getAdminRole,
  getAdminStats,
  listAuditLogs,
  listKnownUsers,
} from "@/lib/admin";
import { listAllTransactions } from "@/lib/billing";
import { listTemplatesByStatus } from "@/lib/marketplace";
import { listAllPayouts } from "@/lib/payouts";
import { isPostgresConfigured } from "@/lib/postgres";
import "../dashboard/dashboard.css";
import "./admin.css";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: "Admin - Space Craft" };

function money(value: number): string {
  return `$${value.toFixed(2)}`;
}

export default async function AdminOverviewPage() {
  const session = await auth();
  const owner = session?.user?.email;
  const role = await getAdminRole(owner);
  if (!role) {
    return (
      <main className="dash">
        <div className="dash-body">
          <p className="dash-empty">
            Access denied. Sign in with an admin account (ADMIN_EMAILS or
            admin_roles).
          </p>
        </div>
      </main>
    );
  }

  const [stats, users, pendingTemplates, transactions, payouts, audit] =
    await Promise.all([
      getAdminStats(),
      listKnownUsers(),
      listTemplatesByStatus("pending"),
      listAllTransactions(),
      listAllPayouts(),
      listAuditLogs(12),
    ]);
  const pendingPayouts = payouts.filter((payout) => payout.status === "requested");
  const recentTransactions = transactions.slice(0, 8);

  const kpis: Array<{ label: string; value: string; hint: string }> = [
    { label: "Known users", value: String(stats.users), hint: `${stats.profiles} profile(s)` },
    { label: "Projects", value: String(stats.projects), hint: `${stats.studio.records} studio record(s)` },
    { label: "Published apps", value: String(stats.publishedSites), hint: `${stats.deployments} deployment(s)` },
    { label: "Revenue", value: money(stats.revenueCompleted), hint: `${stats.transactions} transaction(s)` },
    { label: "Active subscriptions", value: String(stats.subscriptionsActive), hint: `${stats.purchases} purchase(s)` },
    { label: "Templates pending", value: String(stats.templates.pending), hint: `${stats.templates.total} total` },
    { label: "Payouts requested", value: String(stats.payoutsRequested), hint: money(stats.payoutsRequestedAmount) },
    { label: "Audit events", value: String(stats.auditEvents), hint: "admin actions logged" },
  ];

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <span className="dash-user">{owner}</span>
            <span className="admin-role">{role.replace("_", " ")}</span>
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <AdminNav current="/admin" role={role} />

        <div className="admin-page-head">
          <h1>Platform overview</h1>
          <p>
            Real metrics from the database - no sample values. Data as of{" "}
            {new Date().toLocaleString()}.
          </p>
        </div>

        <div className="admin-kpis">
          {kpis.map((kpi) => (
            <div className="admin-kpi" key={kpi.label}>
              <p className="admin-stat-label">{kpi.label}</p>
              <p className="admin-stat-value">{kpi.value}</p>
              <p className="admin-kpi-hint">{kpi.hint}</p>
            </div>
          ))}
        </div>

        <div className="admin-columns">
          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Moderation queue</h2>
              <Link href="/admin/marketplace">Open →</Link>
            </div>
            {pendingTemplates.length ? (
              <ul className="admin-queue">
                {pendingTemplates.slice(0, 6).map((template) => (
                  <li key={template.id}>
                    <strong>{template.name}</strong>
                    <span>{template.creator}</span>
                    <em>{template.price ? money(template.price) : "Free"}</em>
                  </li>
                ))}
                {pendingTemplates.length > 6 && (
                  <li className="admin-queue-more">
                    +{pendingTemplates.length - 6} more…
                  </li>
                )}
              </ul>
            ) : (
              <p className="dash-empty">Nothing to moderate.</p>
            )}
          </section>

          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Payout requests</h2>
              {role === "super_admin" && <Link href="/admin/payouts">Manage →</Link>}
            </div>
            {pendingPayouts.length ? (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Creator</th>
                    <th>Amount</th>
                    <th>Requested</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPayouts.slice(0, 6).map((payout) => (
                    <tr key={payout.id}>
                      <td>{payout.creator}</td>
                      <td>{money(payout.amount)}</td>
                      <td>{new Date(payout.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="dash-empty">No payout request.</p>
            )}
          </section>

          <section className="admin-panel admin-panel-wide">
            <div className="admin-panel-head">
              <h2>Recent transactions</h2>
              <Link href="/admin/transactions">All transactions →</Link>
            </div>
            {recentTransactions.length ? (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>User</th>
                    <th>Plan</th>
                    <th>Provider</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTransactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>{new Date(transaction.createdAt).toLocaleDateString()}</td>
                      <td>{transaction.owner}</td>
                      <td>{transaction.planId}</td>
                      <td>{transaction.provider}</td>
                      <td>{money(transaction.amount)}</td>
                      <td>
                        <span
                          className={`admin-status admin-status-${transaction.status}`}
                        >
                          {transaction.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="dash-empty">No transaction yet.</p>
            )}
          </section>

          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Platform</h2>
            </div>
            <dl className="admin-platform">
              <div>
                <dt>Database engine</dt>
                <dd>{isPostgresConfigured() ? "PostgreSQL" : "SQLite (dev)"}</dd>
              </div>
              <div>
                <dt>Studio tables</dt>
                <dd>{stats.studio.tables}</dd>
              </div>
              <div>
                <dt>Studio records</dt>
                <dd>{stats.studio.records}</dd>
              </div>
              <div>
                <dt>Backend routes</dt>
                <dd>{stats.studio.backendRoutes}</dd>
              </div>
              <div>
                <dt>App users</dt>
                <dd>{stats.studio.appUsers}</dd>
              </div>
              <div>
                <dt>Automation workflows</dt>
                <dd>{stats.studio.workflows}</dd>
              </div>
              <div>
                <dt>Templates</dt>
                <dd>
                  {stats.templates.approved} approved · {stats.templates.pending}{" "}
                  pending · {stats.templates.rejected} rejected ·{" "}
                  {stats.templates.draft} draft
                </dd>
              </div>
            </dl>
          </section>

          <section className="admin-panel">
            <div className="admin-panel-head">
              <h2>Recent admin activity</h2>
            </div>
            {audit.length ? (
              <ul className="admin-audit">
                {audit.map((log) => (
                  <li key={log.id}>
                    <span>
                      <strong>{log.admin}</strong> · <code>{log.action}</code>
                      {log.target ? ` → ${log.target}` : ""}
                      {log.details ? ` (${log.details})` : ""}
                    </span>
                    <span>{new Date(log.createdAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dash-empty">No admin activity yet.</p>
            )}
          </section>
        </div>

        <p className="admin-footnote">
          {users.length} account(s) known by the platform · role: {role}
        </p>
      </div>
    </main>
  );
}
