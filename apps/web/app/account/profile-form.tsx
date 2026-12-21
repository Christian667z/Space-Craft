"use client";

import { useState } from "react";
import "./profile-form.css";

type Status = "idle" | "saving" | "saved" | "error";

type Preferences = {
  language?: string;
  theme?: string;
  emailNotifications?: boolean;
};

/** Redimensionne + recadre une image (cover centré) en data URL. */
function resizeImage(
  file: File,
  width: number,
  height: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        const scale = Math.max(width / image.width, height / image.height);
        const drawWidth = image.width * scale;
        const drawHeight = image.height * scale;
        context.drawImage(
          image,
          (width - drawWidth) / 2,
          (height - drawHeight) / 2,
          drawWidth,
          drawHeight,
        );
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.onerror = () => reject(new Error("Invalid image"));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Read error"));
    reader.readAsDataURL(file);
  });
}

export default function ProfileForm({
  initialName,
  initialBio,
  initialHandle,
  initialAvatar,
  initialBanner,
  initialPreferences,
  fallbackName,
}: {
  initialName: string;
  initialBio: string;
  initialHandle: string;
  initialAvatar: string;
  initialBanner: string;
  initialPreferences: Preferences;
  fallbackName: string;
}) {
  const [displayName, setDisplayName] = useState(initialName);
  const [bio, setBio] = useState(initialBio);
  const [handle, setHandle] = useState(initialHandle);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [banner, setBanner] = useState(initialBanner);
  const [language, setLanguage] = useState(initialPreferences.language ?? "en");
  const [theme, setTheme] = useState(initialPreferences.theme ?? "system");
  const [notifications, setNotifications] = useState(
    initialPreferences.emailNotifications ?? true,
  );
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    if (status === "saving") return;
    if (!displayName.trim()) {
      setStatus("error");
      setMessage("Display name is required.");
      return;
    }
    setStatus("saving");
    setMessage(null);
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName,
          bio,
          handle: handle || null,
          avatarUrl: avatar || "",
          bannerUrl: banner || "",
          preferences: {
            language,
            theme,
            emailNotifications: notifications,
          },
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "save failed");
      setStatus("saved");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not save.");
    }
  };

  const uploadAvatar = async (file?: File) => {
    if (!file) return;
    try {
      setAvatar(await resizeImage(file, 256, 256));
      setStatus("idle");
    } catch {
      setStatus("error");
      setMessage("Invalid image.");
    }
  };

  const uploadBanner = async (file?: File) => {
    if (!file) return;
    try {
      setBanner(await resizeImage(file, 1200, 300));
      setStatus("idle");
    } catch {
      setStatus("error");
      setMessage("Invalid image.");
    }
  };

  return (
    <div className="profile-form">
      <div className="profile-banner-edit">
        <div
          className="profile-banner-preview"
          style={banner ? { backgroundImage: `url(${banner})` } : undefined}
        >
          {!banner && <span>Banner preview (1200×300)</span>}
        </div>
        <div className="profile-media-actions">
          <label className="btn btn-ghost btn-sm">
            Upload banner
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => void uploadBanner(event.target.files?.[0])}
            />
          </label>
          {banner && (
            <button
              type="button"
              className="dash-delete"
              onClick={() => setBanner("")}
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="profile-avatar-edit">
        {avatar ? (
          <img className="profile-avatar-img" src={avatar} alt="" />
        ) : (
          <span className="profile-avatar-fallback">
            {fallbackName.slice(0, 2).toUpperCase()}
          </span>
        )}
        <div className="profile-media-actions">
          <label className="btn btn-ghost btn-sm">
            Upload avatar
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => void uploadAvatar(event.target.files?.[0])}
            />
          </label>
          {avatar && (
            <button
              type="button"
              className="dash-delete"
              onClick={() => setAvatar("")}
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <label className="auth-label" htmlFor="displayName">
        Display name
      </label>
      <input
        id="displayName"
        className="auth-input"
        value={displayName}
        placeholder={fallbackName}
        maxLength={60}
        onChange={(event) => {
          setDisplayName(event.target.value);
          setStatus("idle");
        }}
      />

      <label className="auth-label" htmlFor="handle">
        Public handle
      </label>
      <input
        id="handle"
        className="auth-input"
        value={handle}
        placeholder="space"
        maxLength={30}
        onChange={(event) => {
          setHandle(event.target.value.toLowerCase());
          setStatus("idle");
        }}
      />

      <label className="auth-label" htmlFor="bio">
        Bio
      </label>
      <textarea
        id="bio"
        className="auth-input auth-textarea"
        rows={3}
        value={bio}
        maxLength={300}
        placeholder="Tell us a bit about you…"
        onChange={(event) => {
          setBio(event.target.value);
          setStatus("idle");
        }}
      />

      <div className="profile-prefs">
        <label className="auth-label" htmlFor="language">
          Language
        </label>
        <select
          id="language"
          className="auth-input"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        >
          <option value="en">English</option>
          <option value="fr">Français</option>
          <option value="ht">Kreyòl</option>
          <option value="es">Español</option>
        </select>

        <label className="auth-label" htmlFor="theme">
          Theme
        </label>
        <select
          id="theme"
          className="auth-input"
          value={theme}
          onChange={(event) => setTheme(event.target.value)}
        >
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>

        <label className="profile-check">
          <input
            type="checkbox"
            checked={notifications}
            onChange={(event) => setNotifications(event.target.checked)}
          />
          Email notifications
        </label>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-block"
        onClick={save}
        disabled={status === "saving"}
      >
        {status === "saving"
          ? "Saving…"
          : status === "saved"
            ? "Saved ✓"
            : "Save profile"}
      </button>
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}
