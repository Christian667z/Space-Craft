import Link from "next/link";
import ResetForm from "./reset-form";

export const metadata = { title: "Reset password - Space Craft" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link href="/signin" className="auth-back">
          ← Back to sign in
        </Link>
        <h1>Choose a new password.</h1>
        {token ? (
          <ResetForm token={token} />
        ) : (
          <p className="auth-error">
            This link is incomplete. Request a new reset link from the sign-in
            page.
          </p>
        )}
      </div>
    </main>
  );
}
