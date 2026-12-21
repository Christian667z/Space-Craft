"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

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
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Could not create the account.");
      }
      router.push("/signin?registered=1");
    } catch (signupError) {
      setError(
        signupError instanceof Error
          ? signupError.message
          : "Could not create the account.",
      );
      setBusy(false);
    }
  };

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
