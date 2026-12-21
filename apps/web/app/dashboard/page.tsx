import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { isAdmin } from "@/lib/admin";
import { getActiveSubscription } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import { listOrganizations } from "@/lib/organizations";
import { listProjects, listPublishedSites, summary } from "@/lib/projects";
import { getProfile } from "@/lib/profiles";
import DashboardProjects from "./dashboard-projects";
import "./dashboard.css";

export const metadata: Metadata = { title: "Dashboard - Space Craft" };

export default async function DashboardPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const projects = await listProjects(owner);
  const sites = await listPublishedSites(owner);
  const profile = getProfile(owner);
  const subscription = getActiveSubscription(owner);
  const plan = getPlan(subscription?.planId ?? "free");
  const organizations = listOrganizations(owner);

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <span className="dash-user">{profile?.displayName || owner}</span>
            <Link className="dash-plan" href="/billing">
              {plan?.name ?? "Free"} plan
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/account">
              Account
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button className="btn btn-primary btn-sm" type="submit">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <div className="dash-toolbar">
          <Link className="btn btn-ghost" href="/marketplace">
            Marketplace
          </Link>
          <Link className="btn btn-ghost" href="/creator">
            Creator Studio
          </Link>
          <Link className="btn btn-ghost" href="/team">
            Team
          </Link>
          {isAdmin(owner) && (
            <Link className="btn btn-ghost" href="/admin/marketplace">
              Admin
            </Link>
          )}
        </div>

        <section className="dash-section">
          <div className="dash-section-head">
            <h1>My projects</h1>
            <p>
              {projects.length} saved project{projects.length === 1 ? "" : "s"}
            </p>
          </div>
          <DashboardProjects
            initialProjects={projects.map(summary)}
            organizations={organizations.map((organization) => ({
              id: organization.id,
              name: organization.name,
            }))}
          />
        </section>

        <section className="dash-section">
          <div className="dash-section-head">
            <h2>Published sites</h2>
            <p>
              {sites.length ? `${sites.length} live` : "Nothing published yet"}
            </p>
          </div>
          {sites.length ? (
            <ul className="dash-sites">
              {sites.map((site) => (
                <li key={site.slug}>
                  <a href={site.url} target="_blank" rel="noopener">
                    {site.url}
                  </a>
                  <span>{new Date(site.publishedAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-empty">
              Publish a site from the studio and it will appear here.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
