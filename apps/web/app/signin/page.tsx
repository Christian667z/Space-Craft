import Link from "next/link";
import { auth, signIn, signOut } from "@/auth";

export const metadata = { title: "Sign in - Space Craft" };

const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);
const resendEnabled = Boolean(process.env.AUTH_RESEND_KEY);
const devEnabled = process.env.AUTH_DEV_EMAIL === "1";

const ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: "Wrong email or password.",
  AccessDenied: "Access denied.",
  Configuration: "Sign-in is not configured correctly.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; registered?: string; reset?: string }>;
}) {
  const session = await auth();
  const { error, registered, reset } = await searchParams;
  const signedInEmail = session?.user?.email;

  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link href="/" className="auth-back">
          ← Back to Space Craft
        </Link>
        <h1>{signedInEmail ? "You're signed in." : "Welcome to Space Craft."}</h1>

        {signedInEmail ? (
          <>
            <p className="auth-sub">
              Signed in as <strong>{signedInEmail}</strong>
            </p>
            <Link className="btn btn-primary btn-block" href="/dashboard">
              Continue to dashboard
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/signin" });
              }}
            >
              <button className="btn btn-ghost btn-block" type="submit">
                Sign out
              </button>
            </form>
            <p className="auth-note">
              Sign out to use another account, or to create a new one.
            </p>
          </>
        ) : (
          <>
            {registered && (
              <p className="auth-success">
                Account created. Sign in with your email and password.
              </p>
            )}
            {reset && (
              <p className="auth-success">
                Password updated. Sign in with your new password.
              </p>
            )}
            {error && (
              <p className="auth-error">
                {ERROR_MESSAGES[error] ?? "Sign-in failed. Please try again."}
              </p>
            )}

            <form
              action={async (formData: FormData) => {
                "use server";
                await signIn("password", {
                  email: String(formData.get("email") ?? "").trim(),
                  password: String(formData.get("password") ?? ""),
                  redirectTo: "/dashboard",
                });
              }}
            >
              <label className="auth-label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="auth-input"
              />
              <label className="auth-label" htmlFor="login-password">
                Password
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="current-password"
                placeholder="••••••••"
                className="auth-input"
              />
              <button className="btn btn-primary btn-block" type="submit">
                Sign in
              </button>
            </form>

            <div className="auth-links-row">
              <Link href="/forgot-password">Forgot password?</Link>
              <Link href="/signup">Create account</Link>
            </div>

            {googleEnabled && (
              <>
                <div className="auth-divider">
                  <span>or</span>
                </div>
                <form
                  action={async () => {
                    "use server";
                    await signIn("google", { redirectTo: "/dashboard" });
                  }}
                >
                  <button className="btn btn-ghost btn-block" type="submit">
                    Continue with Google
                  </button>
                </form>
              </>
            )}

            {resendEnabled && (
              <form
                action={async (formData: FormData) => {
                  "use server";
                  const email = String(formData.get("magicEmail") ?? "").trim();
                  await signIn("resend", { email, redirectTo: "/dashboard" });
                }}
              >
                <label className="auth-label" htmlFor="magicEmail">
                  Or get a magic link by email
                </label>
                <input
                  id="magicEmail"
                  name="magicEmail"
                  type="email"
                  required
                  placeholder="you@example.com"
                  className="auth-input"
                />
                <button className="btn btn-ghost btn-block" type="submit">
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
          </>
        )}

        <p className="auth-note">
          By continuing you agree to our{" "}
          <Link href="/legal/terms">Terms</Link> and{" "}
          <Link href="/legal/privacy">Privacy Policy</Link>.
        </p>
      </div>
    </main>
  );
}
