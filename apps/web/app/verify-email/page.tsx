import Link from "next/link";
import { verifyEmailToken } from "@/lib/users";

export const metadata = { title: "Verify email - Space Craft" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const ok = token ? await verifyEmailToken(token) : false;

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>{ok ? "Email verified." : "Invalid link."}</h1>
        <p className="auth-sub">
          {ok
            ? "Your email is confirmed - you can sign in now."
            : "This link is invalid or has expired. Sign in and request a new one."}
        </p>
        <Link className="btn btn-primary btn-block" href="/signin">
          Go to sign in
        </Link>
      </div>
    </main>
  );
}
