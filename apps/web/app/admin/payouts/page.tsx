import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { getAdminRole } from "@/lib/admin";
import { listAllPayouts } from "@/lib/payouts";
import "../../dashboard/dashboard.css";
import "../admin.css";
import { AdminNav } from "../admin-nav";
import PayoutActions from "./payout-actions";

export const metadata: Metadata = { title: "Admin - Payouts" };

export default async function AdminPayoutsPage() {
  const session = await auth();
  const owner = session?.user?.email;
  const role = await getAdminRole(owner);
  if (role !== "super_admin") {
    return (
      <main className="dash">
        <div className="dash-body">
          <p className="dash-empty">
            Access denied. Payouts require a Super Admin role.
          </p>
        </div>
      </main>
    );
  }

  const payouts = await listAllPayouts();
  const requested = payouts.filter((payout) => payout.status === "requested");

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
        <AdminNav current="/admin/payouts" role={role} />

        <section>
          <div className="dash-section-head">
            <h2>Creator payouts</h2>
            <p>
              {requested.length} requested · {payouts.length} total
            </p>
          </div>
          {payouts.length ? (
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Creator</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout.id}>
                    <td>{new Date(payout.createdAt).toLocaleString()}</td>
                    <td>{payout.creator}</td>
                    <td>${payout.amount.toFixed(2)}</td>
                    <td>{payout.status}</td>
                    <td>
                      {payout.status === "requested" ? (
                        <PayoutActions payoutId={payout.id} />
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="dash-empty">No payout requests yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}
