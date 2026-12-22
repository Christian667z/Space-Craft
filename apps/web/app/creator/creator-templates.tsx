"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import SiteThumb from "../components/site-thumb";

export type CreatorTemplateItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  status: string;
  license: string;
  tags: string[];
  reviewNote?: string;
  previewHtml?: string;
};

const FILTERS = ["All", "Approved", "Pending", "Rejected", "Draft"];

export default function CreatorTemplates({
  templates,
}: {
  templates: CreatorTemplateItem[];
}) {
  const [items, setItems] = useState(templates);
  const [filter, setFilter] = useState("All");
  const [busy, setBusy] = useState<string | null>(null);
  const router = useRouter();

  const visible = items.filter(
    (template) =>
      filter === "All" || template.status === filter.toLowerCase(),
  );

  const duplicate = async (id: string) => {
    if (busy) return;
    setBusy(id);
    try {
      const response = await fetch(
        `/api/marketplace/templates/${id}/creator`,
        { method: "POST" },
      );
      if (response.ok) {
        const data = (await response.json()) as {
          template: CreatorTemplateItem;
        };
        setItems((list) => [data.template, ...list]);
      }
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string, name: string) => {
    if (busy) return;
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setBusy(id);
    try {
      const response = await fetch(
        `/api/marketplace/templates/${id}/creator`,
        { method: "DELETE" },
      );
      if (response.ok) {
        setItems((list) => list.filter((item) => item.id !== id));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="creator-filters">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            className={`creator-filter${filter === item ? " creator-filter-active" : ""}`}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>

      {visible.length ? (
        <ul className="creator-templates">
          {visible.map((template) => (
            <li className="creator-template" key={template.id}>
              <div className="creator-template-thumb">
                {template.previewHtml ? (
                  <SiteThumb
                    html={template.previewHtml}
                    title={template.name}
                  />
                ) : (
                  <div className="creator-template-fallback" />
                )}
                <span
                  className={`creator-badge creator-badge-${template.status}`}
                >
                  {template.status}
                </span>
              </div>
              <div className="creator-template-body">
                <h3>{template.name}</h3>
                <p>
                  {template.category} ·{" "}
                  {template.price === 0 ? "Free" : `$${template.price}`} ·{" "}
                  {template.license}
                </p>
                {template.status === "rejected" && template.reviewNote && (
                  <p className="creator-reject-note">
                    Rejected: {template.reviewNote}
                  </p>
                )}
                <div className="creator-template-actions">
                  {template.status === "approved" && (
                    <Link
                      className="dash-link-btn"
                      href={`/marketplace/${template.id}`}
                    >
                      View in marketplace
                    </Link>
                  )}
                  <button
                    type="button"
                    className="dash-link-btn"
                    disabled={busy === template.id}
                    onClick={() => duplicate(template.id)}
                  >
                    Duplicate
                  </button>
                  {(template.status === "draft" ||
                    template.status === "rejected") && (
                    <button
                      type="button"
                      className="dash-delete"
                      disabled={busy === template.id}
                      onClick={() => remove(template.id, template.name)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-empty">No templates in this filter.</p>
      )}
    </>
  );
}
