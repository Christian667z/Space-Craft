import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { canModerate, getAdminRole } from "@/lib/admin";
import { listTemplatesByStatus } from "@/lib/marketplace";
import "../../dashboard/dashboard.css";
import "../../marketplace/marketplace.css";
import "../admin.css";
import { AdminNav } from "../admin-nav";
import ModerateActions from "./moderate-actions";

export const metadata: Metadata = { title: "Admin - Marketplace" };

export default async function AdminMarketplacePage() {
  const session = await auth();
  const owner = session?.user?.email;
  const role = await getAdminRole(owner);

  if (!(await canModerate(owner)) || !role) {
    return (
      <main className="dash">
        <div className="dash-body">
          <p className="dash-empty">
            Access denied. Marketplace moderation requires a Moderator or Super
            Admin role.
          </p>
        </div>
      </main>
    );
  }

  const pending = await listTemplatesByStatus("pending");

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <span className="dash-user">Admin · {owner}</span>
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <AdminNav current="/admin/marketplace" role={role} />
        <section>
          <div className="dash-section-head">
            <h1>Marketplace moderation</h1>
            <p>{pending.length} pending</p>
          </div>
          {pending.length ? (
            <ul className="dash-projects">
              {pending.map((template) => (
                <li className="dash-project" key={template.id}>
                  <div className="dash-project-main">
                    <p className="dash-project-name">{template.name}</p>
                    <p className="dash-project-date">
                      {template.category} ·{" "}
                      {template.price === 0 ? "Free" : `$${template.price}`} · by{" "}
                      {template.creator}
                    </p>
                  </div>
                  <ModerateActions templateId={template.id} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-empty">Nothing to moderate right now.</p>
          )}
        </section>
      </div>
    </main>
  );
}
