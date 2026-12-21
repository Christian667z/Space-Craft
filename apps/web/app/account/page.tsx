import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { getProfile } from "@/lib/profiles";
import ProfileForm from "./profile-form";
import "../dashboard/dashboard.css";
import "./account.css";

export const metadata = { title: "Your account - Space Craft" };

export default async function AccountPage() {
  const session = await auth();
  if (!session?.user?.email) redirect("/signin");

  const owner = session.user.email;
  const profile = getProfile(owner);
  const name = profile?.displayName || session.user.name || owner;
  const initials = name.slice(0, 2).toUpperCase();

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
            <Link className="btn btn-ghost btn-sm" href="/billing">
              Billing
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body account-layout">
        <aside className="account-sidebar">
          <div className="account-profile">
            <span className="account-avatar">{initials}</span>
            <div className="account-meta">
              <strong>{name}</strong>
              <span>{owner}</span>
            </div>
          </div>
          <nav className="account-nav" aria-label="Account navigation">
            <a className="account-nav-active" href="#profile">
              Profile
            </a>
            <Link href="/billing">Billing & plan</Link>
            <Link href="/dashboard">Projects</Link>
          </nav>
        </aside>

        <section className="account-main" id="profile">
          <div className="account-heading">
            <div>
              <span className="mkt-eyebrow">Personal settings</span>
              <h1>Profile</h1>
              <p>Manage how you appear across Space Craft.</p>
            </div>
          </div>

          <div className="account-card">
            <div className="account-card-head">
              <h2>Personal information</h2>
              <p>Updates are visible to collaborators and creators.</p>
            </div>
            <ProfileForm
              initialName={profile?.displayName ?? session.user.name ?? owner}
              initialBio={profile?.bio ?? ""}
              fallbackName={session.user.name ?? owner}
            />
          </div>

          <div className="account-card account-danger">
            <div className="account-card-head">
              <h2>Session</h2>
              <p>Sign out from this browser when you are finished.</p>
            </div>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button className="btn btn-ghost" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
