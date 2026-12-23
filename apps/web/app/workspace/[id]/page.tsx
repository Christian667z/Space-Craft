import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getOrganization, listMembers, memberRole } from "@/lib/organizations";
import { listProjects } from "@/lib/projects";
import "../../dashboard/dashboard.css";
import "../../dashboard/workspace.css";

export const metadata: Metadata = { title: "Workspace - Space Craft" };

export default async function WorkspaceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");
  const { id } = await params;

  const organization = await getOrganization(id);
  if (!organization) notFound();
  const role = await memberRole(id, owner);
  if (!role) notFound();

  const members = await listMembers(id);
  const projects = (await listProjects(owner)).filter(
    (project) => project.orgId === id,
  );

  return (
    <main className="workspace">
      <header className="workspace-header">
        <Link className="workspace-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={26} height={26} />
          Space<span>Craft</span>
        </Link>
        <nav className="workspace-nav">
          <Link className="workspace-nav-link" href="/dashboard">
            ← Workspace
          </Link>
          <Link className="workspace-nav-link" href="/team">
            Team
          </Link>
        </nav>
      </header>

      <div className="workspace-body workspace-detail">
        <aside className="workspace-side">
          <div className="workspace-avatar">{organization.name.slice(0, 2).toUpperCase()}</div>
          <h1>{organization.name}</h1>
          <p className="workspace-handle">@{id.slice(-6)} · you are {role}</p>
          <ul className="workspace-meta">
            <li>{members.length} member(s)</li>
            <li>Owner: {organization.owner}</li>
            <li>{projects.length} project(s)</li>
          </ul>
        </aside>

        <div className="workspace-main">
          <section className="workspace-section">
            <div className="workspace-section-head">
              <h2>Members</h2>
              <Link className="workspace-link" href="/team">
                Invite →
              </Link>
            </div>
            <ul className="workspace-activity">
              {members.map((member) => (
                <li key={member.member}>
                  <span>{member.member}</span>
                  <em>{member.role}</em>
                </li>
              ))}
            </ul>
          </section>

          <section className="workspace-section">
            <div className="workspace-section-head">
              <h2>Projects</h2>
              <Link className="workspace-link" href="/studio">
                Open studio →
              </Link>
            </div>
            {projects.length ? (
              <ul className="workspace-activity">
                {projects.map((project) => (
                  <li key={project.id}>
                    <Link href={`/studio/design?project=${project.id}`}>
                      {project.name}
                    </Link>
                    <em>
                      {new Date(project.updatedAt).toLocaleDateString()}
                    </em>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="workspace-empty">
                No project in this workspace yet. Create one from the Dashboard.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
