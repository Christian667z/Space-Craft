import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { getAdminRole } from "@/lib/admin";
import { listAllTransactions } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import "../../dashboard/dashboard.css";
import "../admin.css";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "Admin - Transactions" };

export default async function AdminTransactionsPage() {
  const session = await auth();
  const owner = session?.user?.email;
  const role = await getAdminRole(owner);
  if (!role) {
    return (
      <main className="dash">
        <div className="dash-body">
          <p className="dash-empty">Access denied.</p>
        </div>
      </main>
    );
  }

  const transactions = await listAllTransactions();

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <span className="dash-user">{owner}</span>
            <Link className="btn btn-ghost btn-sm" href="/admin">
              ← Admin
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <AdminNav current="/admin/transactions" role={role} />

        <section>
          <div className="dash-section-head">
            <h2>All transactions</h2>
            <p>{transactions.length} records</p>
          </div>
          {transactions.length ? (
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
                {transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>{new Date(transaction.createdAt).toLocaleString()}</td>
                    <td>{transaction.owner}</td>
                    <td>
                      {getPlan(transaction.planId)?.name ?? transaction.planId}
                    </td>
                    <td>{transaction.provider}</td>
                    <td>${transaction.amount.toFixed(2)}</td>
                    <td>{transaction.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="dash-empty">No transactions yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}
