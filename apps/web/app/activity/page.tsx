import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listActivity } from "@/lib/activity";
import "../dashboard/dashboard.css";
import "../dashboard/workspace.css";

export const metadata: Metadata = { title: "Activity - Space Craft" };

export default async function ActivityPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const items = await listActivity(owner, 100);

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
        </nav>
      </header>

      <div className="workspace-body workspace-activity-page">
        <div className="workspace-main">
          <section className="workspace-section">
            <div className="workspace-section-head">
              <h1>Recent activity</h1>
              <p className="workspace-count">{items.length} events</p>
            </div>
            {items.length ? (
              <ul className="activity-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <span
                      className={`activity-dot activity-dot-${item.kind}`}
                      aria-hidden="true"
                    />
                    <span className="activity-text">{item.text}</span>
                    <em>{new Date(item.at).toLocaleString()}</em>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="workspace-empty">Nothing yet.</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
