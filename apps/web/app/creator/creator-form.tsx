"use client";

import { useState } from "react";
import { TEMPLATE_CATEGORIES } from "@/lib/marketplace-constants";

type ProjectOption = { id: string; name: string };

export default function CreatorForm({
  projects,
}: {
  projects: ProjectOption[];
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(TEMPLATE_CATEGORIES[0]);
  const [price, setPrice] = useState(0);
  const [license, setLicense] = useState<"commercial" | "personal">("commercial");
  const [tagsInput, setTagsInput] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const tags = tagsInput
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 8);

  const submit = async (mode: "draft" | "submit") => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/marketplace/templates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          category,
          price,
          tags,
          license,
          mode,
          projectId,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "submit failed");
      setMessage(
        mode === "draft"
          ? "Saved as draft - find it in My templates."
          : "Submitted! Your template is waiting for review.",
      );
      setName("");
      setDescription("");
      setPrice(0);
      setTagsInput("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not submit the template.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="creator-form-layout">
      <div className="creator-form">
        <label className="creator-field">
          <span>Template name</span>
          <input
            className="creator-input"
            value={name}
            maxLength={60}
            placeholder="My awesome template"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="creator-field">
          <span>Description</span>
          <textarea
            className="creator-input creator-textarea"
            value={description}
            maxLength={200}
            rows={3}
            placeholder="What makes this template great?"
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <div className="creator-row">
          <label className="creator-field">
            <span>Category</span>
            <select
              className="creator-input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {TEMPLATE_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label className="creator-field">
            <span>Price (USD)</span>
            <input
              className="creator-input"
              type="number"
              min={0}
              max={500}
              value={price}
              onChange={(event) => setPrice(Number(event.target.value))}
            />
          </label>
          <label className="creator-field">
            <span>License</span>
            <select
              className="creator-input"
              value={license}
              onChange={(event) =>
                setLicense(event.target.value as "commercial" | "personal")
              }
            >
              <option value="commercial">Commercial</option>
              <option value="personal">Personal</option>
            </select>
          </label>
        </div>
        <label className="creator-field">
          <span>Tags (comma separated)</span>
          <input
            className="creator-input"
            value={tagsInput}
            placeholder="Responsive, Dark mode, Multi-page"
            onChange={(event) => setTagsInput(event.target.value)}
          />
        </label>
        <label className="creator-field">
          <span>Source project</span>
          <select
            className="creator-input"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>

        {!projects.length && (
          <p className="auth-note">
            You need at least one saved project. Create one in the studio first.
          </p>
        )}

        <div className="creator-form-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => submit("draft")}
            disabled={busy || !projects.length}
          >
            Save draft
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => submit("submit")}
            disabled={busy || !projects.length}
          >
            {busy ? "Submitting…" : "Submit for review"}
          </button>
        </div>
        {message && <p className="auth-note">{message}</p>}
      </div>

      <aside className="creator-form-preview">
        <p className="creator-preview-eyebrow">Live card preview</p>
        <div className="creator-preview-card">
          <div className="creator-preview-thumb" aria-hidden="true" />
          <div className="creator-preview-body">
            <h3>{name || "Your template name"}</h3>
            <p>
              {description ||
                "Short description of what your template does."}
            </p>
            <div className="creator-preview-row">
              <span>{category}</span>
              <strong>{price === 0 ? "Free" : `$${price}`}</strong>
            </div>
            {tags.length > 0 && (
              <div className="creator-preview-tags">
                {tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            )}
            <span className="creator-preview-status">
              {license} license · not submitted yet
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
