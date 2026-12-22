import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listMembers, listOrganizations } from "@/lib/organizations";
import "../dashboard/dashboard.css";
import "./team.css";
import { CreateOrganizationForm, MemberAdd, MemberRemove } from "./team-actions";

export const metadata: Metadata = { title: "Team - Space Craft" };

export default async function TeamPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const organizations = await listOrganizations(owner);
  const membersByOrg = new Map<string, Awaited<ReturnType<typeof listMembers>>>();
  for (const organization of organizations) {
    membersByOrg.set(organization.id, await listMembers(organization.id));
  }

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
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <section>
          <div className="dash-section-head">
            <h1>Team &amp; workspaces</h1>
            <p>{organizations.length} organization(s)</p>
          </div>

          <CreateOrganizationForm />

          {organizations.map((organization) => {
            const members = membersByOrg.get(organization.id) ?? [];
            return (
              <div className="team-org" key={organization.id}>
                <div className="team-org-head">
                  <h2>{organization.name}</h2>
                  <span className="dash-user">
                    {organization.memberCount} member(s) · you are{" "}
                    {organization.role}
                  </span>
                </div>
                <ul className="team-members">
                  {members.map((member) => (
                    <li key={member.member}>
                      <span className="team-member-email">{member.member}</span>
                      <span className="team-member-role">{member.role}</span>
                      {organization.role === "owner" &&
                        member.role !== "owner" && (
                          <MemberRemove
                            orgId={organization.id}
                            email={member.member}
                          />
                        )}
                    </li>
                  ))}
                </ul>
                {organization.role === "owner" && (
                  <MemberAdd orgId={organization.id} />
                )}
              </div>
            );
          })}

          {!organizations.length && (
            <p className="dash-empty">
              No workspace yet. Create one to invite collaborators.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
