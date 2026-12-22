import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  cancelSubscription,
  getActiveSubscription,
  listTransactions,
} from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import "../dashboard/dashboard.css";
import "./billing.css";
import MonCashConfirm from "./moncash-confirm";

export const metadata: Metadata = { title: "Billing - Space Craft" };

export default async function BillingPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const subscription = await getActiveSubscription(owner);
  const plan = getPlan(subscription?.planId ?? "free");
  const transactions = await listTransactions(owner);
  const periodEnd = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString()
    : null;

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/pricing">
              Pricing
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <section>
          <div className="dash-section-head">
            <h1>Billing &amp; Plan</h1>
            <p>{owner}</p>
          </div>
          <div className="billing-card">
            <div>
              <p className="billing-plan">{plan?.name ?? "Free"} plan</p>
              <p className="billing-status">
                {subscription
                  ? `Active · ${subscription.provider}${periodEnd ? ` · renews ${periodEnd}` : ""}`
                  : "No active subscription"}
              </p>
            </div>
            <div className="billing-actions">
              <Link className="btn btn-primary btn-sm" href="/pricing">
                Change plan
              </Link>
              {subscription && (
                <form
                  action={async () => {
                    "use server";
                    await cancelSubscription(owner);
                    redirect("/billing");
                  }}
                >
                  <button className="btn btn-ghost btn-sm" type="submit">
                    Cancel subscription
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        <section>
          <div className="dash-section-head">
            <h2>Payment history</h2>
            <p>
              {transactions.length} transaction
              {transactions.length === 1 ? "" : "s"}
            </p>
          </div>
          {transactions.length ? (
            <table className="billing-table">
              <thead>
                <tr>
                  <th>Date</th>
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
                    <td>
                      {getPlan(transaction.planId)?.name ?? transaction.planId}
                    </td>
                    <td>{transaction.provider}</td>
                    <td>${transaction.amount.toFixed(2)}</td>
                    <td>
                      <span
                        className={`billing-badge billing-${transaction.status}`}
                      >
                        {transaction.status}
                      </span>
                      {transaction.status === "pending" &&
                        transaction.provider === "moncash" && (
                          <MonCashConfirm transactionId={transaction.id} />
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="dash-empty">No payments yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}
