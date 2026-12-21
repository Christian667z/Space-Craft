"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{
    verifyPath?: string;
    emailSent?: boolean;
  } | null>(null);

  const submit = async () => {
    if (busy) return;
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json()) as {
        error?: string;
        verifyPath?: string;
        emailSent?: boolean;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Could not create the account.");
      }
      setDone({ verifyPath: data.verifyPath, emailSent: data.emailSent });
    } catch (signupError) {
      setError(
        signupError instanceof Error
          ? signupError.message
          : "Could not create the account.",
      );
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div>
        <p className="auth-success">Account created.</p>
        <p className="auth-sub">
          {done.emailSent
            ? "Check your inbox to confirm your email, then sign in."
            : "Confirm your email address, then sign in."}
        </p>
        {done.verifyPath && (
          <p className="auth-note">
            Dev mode - no email service configured:{" "}
            <a href={done.verifyPath}>confirm your email</a>
          </p>
        )}
        <a className="btn btn-primary btn-block" href="/signin">
          Go to sign in
        </a>
      </div>
    );
  }

  return (
    <div>
      <label className="auth-label" htmlFor="signup-email">
        Email
      </label>
      <input
        id="signup-email"
        className="auth-input"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label className="auth-label" htmlFor="signup-password">
        Password (8 characters minimum)
      </label>
      <input
        id="signup-password"
        className="auth-input"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <label className="auth-label" htmlFor="signup-confirm">
        Confirm password
      </label>
      <input
        id="signup-confirm"
        className="auth-input"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={confirm}
        onChange={(event) => setConfirm(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") void submit();
        }}
      />
      <button
        type="button"
        className="btn btn-primary btn-block"
        onClick={submit}
        disabled={busy}
      >
        {busy ? "Creating…" : "Create account"}
      </button>
      {error && <p className="auth-error">{error}</p>}
    </div>
  );
}
