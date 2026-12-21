import Link from "next/link";
import SignupForm from "./signup-form";

export const metadata = { title: "Create account - Space Craft" };

export default function SignupPage() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link href="/signin" className="auth-back">
          ← Back to sign in
        </Link>
        <h1>Create your account.</h1>
        <p className="auth-sub">
          One account for your projects, templates and workspaces.
        </p>
        <SignupForm />
      </div>
    </main>
  );
}
