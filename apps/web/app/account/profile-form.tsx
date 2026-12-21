"use client";

import { useState } from "react";

type Status = "idle" | "saving" | "saved" | "error";

export default function ProfileForm({
  initialName,
  initialBio,
  fallbackName,
}: {
  initialName: string;
  initialBio: string;
  fallbackName: string;
}) {
  const [displayName, setDisplayName] = useState(initialName);
  const [bio, setBio] = useState(initialBio);
  const [status, setStatus] = useState<Status>("idle");

  const save = async () => {
    if (status === "saving") return;
    if (!displayName.trim()) {
      setStatus("error");
      return;
    }
    setStatus("saving");
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName, bio }),
      });
      setStatus(response.ok ? "saved" : "error");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="account-form">
      <div className="account-field">
        <label htmlFor="displayName">Display name</label>
        <input
          id="displayName"
          value={displayName}
          placeholder={fallbackName}
          maxLength={60}
          onChange={(event) => {
            setDisplayName(event.target.value);
            setStatus("idle");
          }}
        />
      </div>
      <div className="account-field">
        <div className="account-field-head">
          <label htmlFor="bio">Bio</label>
          <span>{bio.length}/300</span>
        </div>
        <textarea
          id="bio"
          rows={4}
          value={bio}
          maxLength={300}
          placeholder="Tell us a bit about you…"
          onChange={(event) => {
            setBio(event.target.value);
            setStatus("idle");
          }}
        />
      </div>
      <div className="account-form-actions">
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
              : "Save changes"}
        </button>
        {status === "error" && (
          <p className="auth-note">Could not save. Try again.</p>
        )}
      </div>
    </div>
  );
}
