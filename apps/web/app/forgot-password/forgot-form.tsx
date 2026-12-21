"use client";

import Link from "next/link";
import { useState } from "react";

export default function ForgotForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [resetPath, setResetPath] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setResetPath(undefined);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json()) as {
        error?: string;
        resetPath?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Request failed.");
      setMessage(
        "If an account exists for this email, a reset link has been generated.",
      );
      setResetPath(data.resetPath);
    } catch (forgotError) {
      setError(
        forgotError instanceof Error ? forgotError.message : "Request failed.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="auth-label" htmlFor="forgot-email">
        Email
      </label>
      <input
        id="forgot-email"
        className="auth-input"
        type="email"
        placeholder="you@example.com"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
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
        {busy ? "Sending…" : "Send reset link"}
      </button>
      {message && <p className="auth-success">{message}</p>}
      {resetPath && (
        <p className="auth-note">
          Dev mode - no email service configured, here is your link:{" "}
          <Link href={resetPath}>{resetPath}</Link>
        </p>
      )}
      {error && <p className="auth-error">{error}</p>}
    </div>
  );
}
