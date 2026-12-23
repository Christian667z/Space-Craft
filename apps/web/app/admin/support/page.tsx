import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { getAdminRole } from "@/lib/admin";
import { isSupportStaff } from "@/lib/support";
import SupportCenter from "../../components/support-center";
import "../../dashboard/dashboard.css";
import "../admin.css";
import { AdminNav } from "../admin-nav";

export const metadata: Metadata = { title: "Admin - Support" };

export default async function AdminSupportPage() {
  const session = await auth();
  const owner = session?.user?.email;
  const role = await getAdminRole(owner);
  if (!role || !(await isSupportStaff(owner))) {
    return (
      <main className="dash">
        <div className="dash-body">
          <p className="dash-empty">
            Access denied. Support requires an admin account with the Support,
            Moderator or Super Admin role.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <span className="dash-user">{owner}</span>
            <span className="admin-role">{role.replace("_", " ")}</span>
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <AdminNav current="/admin/support" role={role} />
        <div className="admin-page-head">
          <h1>Support inbox</h1>
          <p>
            Every ticket from every user, with the full conversation and staff
            replies.
          </p>
        </div>
        <SupportCenter staff />
      </div>
    </main>
  );
}
