"use client";

import { useRouter } from "next/navigation";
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
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  const submit = async () => {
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
          projectId,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "submit failed");
      setMessage("Submitted! Your template is waiting for review.");
      setName("");
      setDescription("");
      setPrice(0);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not submit the template.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="creator-form">
      <div className="creator-form-grid">
        <label className="creator-field">
          <span>Template name</span>
          <input
            className="creator-input"
            value={name}
            maxLength={60}
            placeholder="My awesome template"
            onChange={(event) => setName(event.target.value)}
          />
          <small>{name.length}/60</small>
        </label>
        <label className="creator-field">
          <span>Description</span>
          <textarea
            className="creator-input creator-textarea"
            value={description}
            maxLength={200}
            rows={4}
            placeholder="What makes this template great?"
            onChange={(event) => setDescription(event.target.value)}
          />
          <small>{description.length}/200</small>
        </label>
      </div>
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
      </div>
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
      <button
        type="button"
        className="btn btn-primary"
        onClick={submit}
        disabled={busy || !projects.length}
      >
        {busy ? "Submitting…" : "Submit for review"}
      </button>
      {message && <p className="auth-note">{message}</p>}
    </div>
  );
}
