import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { getAdminRole, listKnownUsers } from "@/lib/admin";
import { getPlan } from "@/lib/plans";
import "../../dashboard/dashboard.css";
import "../admin.css";
import { AdminNav } from "../admin-nav";
import RoleForm from "./role-form";

export const metadata: Metadata = { title: "Admin - Users" };

export default async function AdminUsersPage() {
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

  const users = await listKnownUsers();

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
        <AdminNav current="/admin/users" role={role} />

        {role === "super_admin" && <RoleForm />}

        <section>
          <div className="dash-section-head">
            <h2>Known users</h2>
            <p>{users.length} accounts</p>
          </div>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Plan</th>
                <th>Projects</th>
                <th>Admin role</th>
                <th>Last seen</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.email}>
                  <td>{user.email}</td>
                  <td>
                    {user.adminRole
                      ? "Agency (admin)"
                      : (getPlan(user.planId)?.name ?? user.planId)}
                  </td>
                  <td>{user.projectCount}</td>
                  <td>{user.adminRole?.replace("_", " ") ?? "-"}</td>
                  <td>{new Date(user.lastSeen).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
