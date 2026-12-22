"use client";

import { useState } from "react";

export type PublishedSiteItem = {
  slug: string;
  url: string;
  publishedAt: string;
};

export default function PublishedSites({
  sites,
}: {
  sites: PublishedSiteItem[];
}) {
  const [items, setItems] = useState(sites);
  const [versions, setVersions] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const loadVersions = async (slug: string) => {
    if (versions[slug]) {
      setVersions((current) => {
        const next = { ...current };
        delete next[slug];
        return next;
      });
      return;
    }
    setBusy(slug);
    try {
      const response = await fetch(`/api/published/${slug}`);
      if (response.ok) {
        const data = (await response.json()) as { versions: string[] };
        setVersions((current) => ({ ...current, [slug]: data.versions }));
      }
    } finally {
      setBusy(null);
    }
  };

  const rollback = async (slug: string, version: string) => {
    if (!window.confirm(`Restore version ${version}? The current version is archived too.`)) {
      return;
    }
    setBusy(slug);
    try {
      const response = await fetch(`/api/published/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "rollback", version }),
      });
      if (response.ok) {
        setVersions((current) => {
          const next = { ...current };
          delete next[slug];
          return next;
        });
      }
    } finally {
      setBusy(null);
    }
  };

  const unpublish = async (slug: string) => {
    if (!window.confirm("Unpublish this site? Its files will be deleted.")) {
      return;
    }
    setBusy(slug);
    try {
      const response = await fetch(`/api/published/${slug}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setItems((list) => list.filter((site) => site.slug !== slug));
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <ul className="dash-sites">
      {items.map((site) => (
        <li className="dash-site" key={site.slug}>
          <div className="dash-site-main">
            <a href={site.url} target="_blank" rel="noopener">
              {site.url}
            </a>
            <span className="site-live-badge">Live</span>
            <span>{new Date(site.publishedAt).toLocaleString()}</span>
          </div>
          <div className="dash-project-actions">
            <a
              className="dash-link-btn"
              href={site.url}
              target="_blank"
              rel="noopener"
            >
              Visit ↗
            </a>
            <button
              type="button"
              className="dash-link-btn"
              disabled={busy === site.slug}
              onClick={() => loadVersions(site.slug)}
            >
              {busy === site.slug
                ? "…"
                : versions[site.slug]
                  ? "Hide versions"
                  : "Versions"}
            </button>
            <button
              type="button"
              className="dash-delete"
              disabled={busy === site.slug}
              onClick={() => unpublish(site.slug)}
            >
              Unpublish
            </button>
          </div>
          {versions[site.slug] && (
            <ul className="dash-versions">
              {versions[site.slug].map((version) => (
                <li key={version}>
                  <span>{version}</span>
                  <button
                    type="button"
                    className="dash-link-btn"
                    disabled={busy === site.slug}
                    onClick={() => rollback(site.slug, version)}
                  >
                    Restore
                  </button>
                </li>
              ))}
              {!versions[site.slug].length && (
                <li>
                  <span>No previous versions yet.</span>
                </li>
              )}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
