import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listTemplatesByCreator } from "@/lib/marketplace";
import { getCreatorBalance, listCreatorPayouts, MIN_PAYOUT_USD } from "@/lib/payouts";
import { listProjects } from "@/lib/projects";
import "../dashboard/dashboard.css";
import "../marketplace/marketplace.css";
import "./creator.css";
import CreatorForm from "./creator-form";
import RequestPayoutButton from "./creator-payout-button";

export const metadata: Metadata = { title: "Creator Studio - Space Craft" };

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
};

export default async function CreatorPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const projects = await listProjects(owner);
  const templates = listTemplatesByCreator(owner);
  const balance = getCreatorBalance(owner);
  const payouts = listCreatorPayouts(owner);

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
            <Link className="btn btn-ghost btn-sm" href="/marketplace">
              Marketplace
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <section className="creator-overview">
          <div className="creator-heading">
            <div>
              <span className="mkt-eyebrow">Creator workspace</span>
              <h1>Creator Studio</h1>
              <p>Publish templates, track earnings and grow your library.</p>
            </div>
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Back to dashboard
            </Link>
          </div>

          <div className="creator-stats">
            <div className="creator-stat creator-stat-primary">
              <span>Available balance</span>
              <strong>${balance.available.toFixed(2)}</strong>
              <p>Ready for payout</p>
            </div>
            <div className="creator-stat">
              <span>Total earned</span>
              <strong>${balance.totalEarned.toFixed(2)}</strong>
              <p>Lifetime earnings</p>
            </div>
            <div className="creator-stat">
              <span>Requested</span>
              <strong>${balance.requested.toFixed(2)}</strong>
              <p>Being processed</p>
            </div>
            <div className="creator-stat">
              <span>Paid out</span>
              <strong>${balance.paidOut.toFixed(2)}</strong>
              <p>Successfully sent</p>
            </div>
            <div className="creator-payout">
              <RequestPayoutButton
                disabled={balance.available < MIN_PAYOUT_USD}
              />
              <p>Minimum ${MIN_PAYOUT_USD} · 80% share</p>
            </div>
          </div>

          {payouts.length > 0 && (
            <div className="creator-payout-history">
              <h2>Recent payouts</h2>
              <ul>
                {payouts.slice(0, 4).map((payout) => (
                  <li key={payout.id}>
                    <div>
                      <strong>${payout.amount.toFixed(2)}</strong>
                      <span>{new Date(payout.createdAt).toLocaleDateString()}</span>
                    </div>
                    <span
                      className={`creator-status creator-status-${payout.status === "paid" ? "approved" : payout.status === "rejected" ? "rejected" : "pending"}`}
                    >
                      {payout.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="creator-workspace">
          <div className="creator-workspace-head">
            <div>
              <span className="mkt-eyebrow">New product</span>
              <h2>Submit a template</h2>
              <p>Turn a project into a polished marketplace listing.</p>
            </div>
            <span className="creator-step">01 / Product details</span>
          </div>
          <CreatorForm
            projects={projects.map((project) => ({
              id: project.id,
              name: project.name,
            }))}
          />
        </section>

        <section className="creator-library">
          <div className="creator-workspace-head">
            <div>
              <span className="mkt-eyebrow">Your library</span>
              <h2>My templates</h2>
              <p>{templates.length} submitted</p>
            </div>
          </div>
          {templates.length ? (
            <ul className="dash-projects">
              {templates.map((template) => (
                <li className="dash-project" key={template.id}>
                  <div className="dash-project-main">
                    <p className="dash-project-name">{template.name}</p>
                    <p className="dash-project-date">
                      {template.category} ·{" "}
                      {template.price === 0 ? "Free" : `$${template.price}`}
                    </p>
                  </div>
                  <span
                    className={`creator-status creator-status-${template.status}`}
                  >
                    {STATUS_LABELS[template.status] ?? template.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-empty">
              You have not submitted any template yet.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
