import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import SupportCenter from "../components/support-center";
import "../dashboard/dashboard.css";

export const metadata: Metadata = { title: "Support - Space Craft" };

export default async function SupportPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/signin");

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
            <Link className="btn btn-ghost btn-sm" href="/account">
              Account
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <div className="admin-page-head">
          <h1>Support</h1>
          <p>
            Open a ticket, follow the conversation with our team and close it
            once solved.
          </p>
        </div>
        <SupportCenter />
      </div>
    </main>
  );
}
