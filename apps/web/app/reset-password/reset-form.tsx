"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ResetForm({ token }: { token: string }) {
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
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Reset failed.");
      router.push("/signin?reset=1");
    } catch (resetError) {
      setError(
        resetError instanceof Error ? resetError.message : "Reset failed.",
      );
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="auth-label" htmlFor="reset-password">
        New password (8 characters minimum)
      </label>
      <input
        id="reset-password"
        className="auth-input"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <label className="auth-label" htmlFor="reset-confirm">
        Confirm password
      </label>
      <input
        id="reset-confirm"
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
        {busy ? "Saving…" : "Save new password"}
      </button>
      {error && <p className="auth-error">{error}</p>}
    </div>
  );
}
