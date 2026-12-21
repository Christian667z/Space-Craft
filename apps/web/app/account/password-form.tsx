"use client";

import { useState } from "react";

type Status = "idle" | "saving" | "saved" | "error";

/** Définit / change le mot de passe du compte connecté (hash bcrypt côté serveur). */
export default function PasswordForm({
  hasPassword,
}: {
  hasPassword: boolean;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    if (status === "saving") return;
    setMessage(null);
    if (password.length < 8) {
      setStatus("error");
      setMessage("8 characters minimum.");
      return;
    }
    if (password !== confirm) {
      setStatus("error");
      setMessage("Passwords do not match.");
      return;
    }
    setStatus("saving");
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ currentPassword, password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      setStatus("saved");
      setCurrentPassword("");
      setPassword("");
      setConfirm("");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not save.");
    }
  };

  return (
    <div>
      {hasPassword && (
        <>
          <label className="auth-label" htmlFor="current-password">
            Current password
          </label>
          <input
            id="current-password"
            className="auth-input"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
              setStatus("idle");
            }}
          />
        </>
      )}
      <label className="auth-label" htmlFor="new-password">
        New password
      </label>
      <input
        id="new-password"
        className="auth-input"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
          setStatus("idle");
        }}
      />
      <label className="auth-label" htmlFor="confirm-password">
        Confirm password
      </label>
      <input
        id="confirm-password"
        className="auth-input"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        value={confirm}
        onChange={(event) => {
          setConfirm(event.target.value);
          setStatus("idle");
        }}
      />
      <button
        type="button"
        className="btn btn-primary"
        onClick={save}
        disabled={status === "saving"}
      >
        {status === "saving"
          ? "Saving…"
          : status === "saved"
            ? "Saved ✓"
            : "Save password"}
      </button>
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}
