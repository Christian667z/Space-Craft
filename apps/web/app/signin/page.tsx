import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";

export const metadata = { title: "Sign in - Space Craft" };

const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);
const resendEnabled = Boolean(process.env.AUTH_RESEND_KEY);
const devEnabled = process.env.AUTH_DEV_EMAIL === "1";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/dashboard");
  const { error } = await searchParams;

  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link href="/" className="auth-back">
          ← Back to Space Craft
        </Link>
        <h1>Welcome back.</h1>
        <p className="auth-sub">
          Sign in to keep your purchases, re-download your files and manage your
          licenses.
        </p>

        {error && (
          <p className="auth-error">
            {error === "CredentialsSignin"
              ? "That email could not be used to sign in."
              : "Sign-in failed. Please try again."}
          </p>
        )}

        {googleEnabled && (
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/dashboard" });
            }}
          >
            <button
              className="btn btn-ghost btn-block auth-google"
              type="submit"
            >
              Continue with Google
            </button>
          </form>
        )}

        {googleEnabled && resendEnabled && (
          <div className="auth-divider">
            <span>or</span>
          </div>
        )}

        {resendEnabled && (
          <form
            action={async (formData: FormData) => {
              "use server";
              const email = String(formData.get("email") ?? "").trim();
              await signIn("resend", { email, redirectTo: "/dashboard" });
            }}
          >
            <label className="auth-label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              placeholder="you@example.com"
              className="auth-input"
            />
            <button className="btn btn-primary btn-block" type="submit">
              Send me a magic link
            </button>
          </form>
        )}

        {devEnabled && (
          <div className="auth-dev">
            <p className="auth-dev-title">Dev mode · no email needed</p>
            <form
              action={async (formData: FormData) => {
                "use server";
                const email = String(formData.get("devEmail") ?? "").trim();
                await signIn("dev-email", { email, redirectTo: "/dashboard" });
              }}
            >
              <label className="auth-label" htmlFor="devEmail">
                Email
              </label>
              <input
                id="devEmail"
                name="devEmail"
                type="email"
                required
                placeholder="you@example.com"
                className="auth-input"
              />
              <button className="btn btn-dark btn-block" type="submit">
                Sign in (dev)
              </button>
            </form>
          </div>
        )}

        {!googleEnabled && !resendEnabled && !devEnabled && (
          <p className="auth-note">
            Sign-in is not configured yet. Set AUTH_GOOGLE_ID /
            AUTH_GOOGLE_SECRET or AUTH_RESEND_KEY in your environment.
          </p>
        )}

        <p className="auth-note">
          By continuing you agree to our Terms and Privacy Policy.
        </p>
      </div>
    </main>
  );
}
