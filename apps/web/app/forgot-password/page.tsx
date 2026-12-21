import Link from "next/link";
import ForgotForm from "./forgot-form";

export const metadata = { title: "Forgot password - Space Craft" };

export default function ForgotPasswordPage() {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link href="/signin" className="auth-back">
          ← Back to sign in
        </Link>
        <h1>Reset your password.</h1>
        <p className="auth-sub">
          Enter your email and we will send you a secure reset link (valid for
          one hour).
        </p>
        <ForgotForm />
      </div>
    </main>
  );
}
