import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { getAdminRole, listAuditLogs, listKnownUsers } from "@/lib/admin";
import { listAllTransactions } from "@/lib/billing";
import { listTemplatesByStatus } from "@/lib/marketplace";
import { listAllPayouts } from "@/lib/payouts";
import "../dashboard/dashboard.css";
import "./admin.css";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: "Admin - Space Craft" };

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

  const users = await listKnownUsers();
  const pendingTemplates = await listTemplatesByStatus("pending");
  const transactions = await listAllTransactions();
  const pendingPayouts = (await listAllPayouts()).filter(
    (p) => p.status === "requested",
  );
  const audit = await listAuditLogs(12);
  const revenue = transactions
    .filter((transaction) => transaction.status === "completed")
    .reduce((sum, transaction) => sum + transaction.amount, 0);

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

        <div className="admin-stats">
          <div className="admin-stat">
            <p className="admin-stat-label">Known users</p>
            <p className="admin-stat-value">{users.length}</p>
          </div>
          <div className="admin-stat">
            <p className="admin-stat-label">Templates pending</p>
            <p className="admin-stat-value">{pendingTemplates.length}</p>
          </div>
          <div className="admin-stat">
            <p className="admin-stat-label">Subscriptions revenue</p>
            <p className="admin-stat-value">${revenue.toFixed(2)}</p>
          </div>
          <div className="admin-stat">
            <p className="admin-stat-label">Payouts requested</p>
            <p className="admin-stat-value">{pendingPayouts.length}</p>
          </div>
        </div>

        <section>
          <div className="dash-section-head">
            <h2>Recent admin activity</h2>
            <p>Audit log</p>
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
    </main>
  );
}
