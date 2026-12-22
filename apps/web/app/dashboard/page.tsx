import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import HandleChip from "../components/handle-chip";
import WorkspaceSideLinks from "../components/workspace-side-links";
import { listActivity } from "@/lib/activity";
import { isAdmin } from "@/lib/admin";
import { getActiveSubscription, getEffectivePlanId } from "@/lib/billing";
import { listOrganizations } from "@/lib/organizations";
import { getPlan } from "@/lib/plans";
import { enqueue } from "@/lib/jobs";
import { ensureProjectPreviews } from "@/lib/preview";
import { listProjects, listPublishedSites, summary } from "@/lib/projects";
import { getProfile } from "@/lib/profiles";
import { ensureUser, getUserCreatedAt } from "@/lib/users";
import DashboardProjects from "./dashboard-projects";
import PublishedSites from "./published-sites";
import "./dashboard.css";
import "./workspace.css";

export const metadata: Metadata = { title: "Workspace - Space Craft" };

export default async function DashboardPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  await ensureUser(owner);
  const profile = await getProfile(owner);
  const subscription = await getActiveSubscription(owner);
  const plan = getPlan(await getEffectivePlanId(owner));
  const organizations = await listOrganizations(owner);
  const sites = await listPublishedSites(owner);
  // Les miniatures manquantes sont générées en arrière-plan (par lots),
  // sans bloquer la réponse HTTP.
  enqueue(() => ensureProjectPreviews(owner));
  const storedProjects = await listProjects(owner);

  const name = profile?.displayName || session.user?.name || owner;
  const initials = name.slice(0, 2).toUpperCase();
  const handle = owner.split("@")[0];

  // Miniatures mises en cache à la sauvegarde : affichées uniquement si valides.
  const projects = storedProjects.map((project) => ({
    ...summary(project),
    previewHtml:
      project.previewStatus === "ready" ? project.previewHtml : undefined,
  }));

  const activity = await listActivity(owner, 8);

  // Vraie date de création du compte (table users), pas une approximation.
  const createdAt = await getUserCreatedAt(owner);
  const joinedAt = createdAt
    ? new Date(createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
      })
    : null;

  return (
    <main className="workspace">
      <header className="workspace-header">
        <Link className="workspace-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <nav className="workspace-nav">
          <Link className="workspace-nav-link workspace-nav-active" href="/dashboard">
            Dashboard
          </Link>
          <Link className="workspace-nav-link" href="/marketplace">
            Marketplace
          </Link>
          <Link className="workspace-nav-link" href="/studio">
            Studio
          </Link>
          <Link className="workspace-nav-link" href="/creator">
            Creator Studio
          </Link>
        </nav>
        <div className="workspace-user">
          <span className="workspace-user-name">{name}</span>
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          >
            <button className="workspace-signout" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div
        className="workspace-banner"
        aria-hidden="true"
        style={
          profile?.bannerUrl
            ? {
                background: `center / cover no-repeat url(${profile.bannerUrl})`,
              }
            : undefined
        }
      />

      <div className="workspace-body">
        <aside className="workspace-side">
          {profile?.avatarUrl ? (
            <img
              className="workspace-avatar workspace-avatar-img"
              src={profile.avatarUrl}
              alt={name}
            />
          ) : (
            <div className="workspace-avatar">{initials}</div>
          )}
          <h1>{name}&rsquo;s Workspace</h1>
          <HandleChip handle={handle} />
          <p className="workspace-bio">
            {profile?.bio ||
              "Building websites with Space Craft - templates, code and creative work."}
          </p>

          <ul className="workspace-meta">
            {joinedAt && <li>Joined {joinedAt}</li>}
            <li>{owner}</li>
            <li>
              {plan?.name ?? "Free"} plan
              {(await isAdmin(owner)) ? " (admin)" : ""}
            </li>
          </ul>

          <WorkspaceSideLinks admin={await isAdmin(owner)} />

          {activity.length > 0 && (
            <div className="workspace-activity">
              <p className="workspace-activity-title">
                Recent activity
                <Link className="workspace-activity-more" href="/activity">
                  View all →
                </Link>
              </p>
              <ul>
                {activity.map((item) => (
                  <li key={item.id}>
                    <span>{item.text}</span>
                    <em>{new Date(item.at).toLocaleDateString()}</em>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="workspace-upgrade">
            <p>Unlock unlimited projects</p>
            <Link className="workspace-upgrade-btn" href="/pricing">
              View plans →
            </Link>
          </div>
        </aside>

        <div className="workspace-main">
          <section className="workspace-section">
            <div className="workspace-section-head">
              <h2>Workspaces</h2>
              <Link className="workspace-link" href="/team">
                Manage →
              </Link>
            </div>
            <div className="workspace-folders">
              {organizations.map((organization) => (
                <div className="workspace-folder" key={organization.id}>
                  <Link
                    className="workspace-folder-main"
                    href={`/workspace/${organization.id}`}
                  >
                    <span className="workspace-folder-icon">▤</span>
                    <span className="workspace-folder-name">
                      {organization.name}
                    </span>
                    <span className="workspace-folder-meta">
                      {organization.memberCount} member
                      {organization.memberCount > 1 ? "s" : ""} · {organization.role}
                    </span>
                  </Link>
                  <Link
                    className="workspace-folder-members"
                    href="/team"
                    title="Manage members"
                  >
                    Members →
                  </Link>
                </div>
              ))}
              {!organizations.length && (
                <p className="workspace-empty">
                  No shared workspace yet. Create one from the Team page.
                </p>
              )}
            </div>
          </section>

          <section className="workspace-section">
            <div className="workspace-section-head">
              <h2>Files</h2>
              <p className="workspace-count">
                {projects.length} project{projects.length === 1 ? "" : "s"} ·{" "}
                {sites.length} published
              </p>
            </div>
            <DashboardProjects
              initialProjects={projects}
              organizations={organizations.map((organization) => ({
                id: organization.id,
                name: organization.name,
              }))}
            />
          </section>

          <section className="workspace-section">
            <div className="workspace-section-head">
              <h2>Published sites</h2>
              <Link className="workspace-link" href="/studio">
                Open studio →
              </Link>
            </div>
            {sites.length ? (
              <PublishedSites sites={sites} />
            ) : (
              <p className="workspace-empty">
                Publish a site from the studio and it will appear here.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
