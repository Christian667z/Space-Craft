import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  countCreatorSales,
  listTemplatesByCreator,
} from "@/lib/marketplace";
import {
  getCreatorBalance,
  listCreatorPayouts,
  MIN_PAYOUT_USD,
} from "@/lib/payouts";
import { listProjects } from "@/lib/projects";
import "../dashboard/dashboard.css";
import "./creator.css";
import CreatorForm from "./creator-form";
import CreatorTemplates from "./creator-templates";
import RequestPayoutButton from "./creator-payout-button";

export const metadata: Metadata = { title: "Creator Studio - Space Craft" };

export default async function CreatorPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const projects = await listProjects(owner);
  const templates = await listTemplatesByCreator(owner);
  const balance = await getCreatorBalance(owner);
  const payouts = await listCreatorPayouts(owner);
  const sales = await countCreatorSales(owner);
  const activeTemplates = templates.filter(
    (template) => template.status === "approved",
  ).length;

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
            <Link className="btn btn-ghost btn-sm" href="/studio">
              Studio
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <section>
          <div className="dash-section-head">
            <h1>Creator Studio</h1>
            <p>Sell your templates on Space Craft · 80% creator share</p>
          </div>

          <div className="creator-kpis">
            <div className="creator-kpi">
              <p>Total earned</p>
              <strong>${balance.totalEarned.toFixed(2)}</strong>
            </div>
            <div className="creator-kpi creator-kpi-highlight">
              <p>Available balance</p>
              <strong>${balance.available.toFixed(2)}</strong>
            </div>
            <div className="creator-kpi">
              <p>Requested</p>
              <strong>${balance.requested.toFixed(2)}</strong>
            </div>
            <div className="creator-kpi">
              <p>Paid out</p>
              <strong>${balance.paidOut.toFixed(2)}</strong>
            </div>
            <div className="creator-kpi">
              <p>Total sales</p>
              <strong>{sales}</strong>
            </div>
            <div className="creator-kpi">
              <p>Active templates</p>
              <strong>{activeTemplates}</strong>
            </div>
          </div>

          <div className="creator-payout-actions">
            <RequestPayoutButton
              disabled={balance.available < MIN_PAYOUT_USD}
              minimum={MIN_PAYOUT_USD}
            />
            <div className="creator-payout-links">
              <a href="#payouts">Payout history</a>
              <a href="#payout-method">Payout method</a>
            </div>
          </div>
          <p className="creator-payout-note" id="payout-method">
            Payout method: processed manually after review
            (Stripe / bank to be configured) · ${MIN_PAYOUT_USD}.00 minimum
          </p>

          {payouts.length > 0 && (
            <ul className="creator-payouts" id="payouts">
              {payouts.map((payout) => (
                <li key={payout.id}>
                  <span>${payout.amount.toFixed(2)}</span>
                  <span
                    className={`creator-badge creator-badge-${payout.status === "paid" ? "approved" : payout.status === "rejected" ? "rejected" : "pending"}`}
                  >
                    {payout.status}
                  </span>
                  <em>{new Date(payout.createdAt).toLocaleString()}</em>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="dash-section-head">
            <h2>Submit a template</h2>
            <p>Turn one of your projects into a marketplace product</p>
          </div>
          <CreatorForm
            projects={projects.map((project) => ({
              id: project.id,
              name: project.name,
            }))}
          />
        </section>

        <section>
          <div className="dash-section-head">
            <h2>My templates</h2>
            <p>{templates.length} total</p>
          </div>
          <CreatorTemplates
            templates={templates.map((template) => ({
              id: template.id,
              name: template.name,
              category: template.category,
              price: template.price,
              status: template.status,
              license: template.license,
              tags: template.tags,
              reviewNote: template.reviewNote,
              previewHtml: template.previewHtml,
            }))}
          />
        </section>
      </div>
    </main>
  );
}
