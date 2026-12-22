import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exportPageToHtml } from "@spacecraft/components";
import type { Project } from "@spacecraft/studio-core";
import {
  creatorDisplayName,
  creatorHandle,
  ensureMarketplaceSeeded,
  listTemplatesWithDocuments,
} from "@/lib/marketplace";
import { ensureTemplatePreviews } from "@/lib/preview";
import { getProfile } from "@/lib/profiles";
import "../../marketplace-browser.css";
import SiteThumb from "../../../components/site-thumb";

export const metadata: Metadata = { title: "Creator - Space Craft" };

export default async function CreatorProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  await ensureMarketplaceSeeded();
  await ensureTemplatePreviews();
  const allTemplates = await listTemplatesWithDocuments({ sort: "newest" });
  const handles = new Map<string, string>();
  for (const template of allTemplates) {
    if (!handles.has(template.creator)) {
      handles.set(template.creator, await creatorHandle(template.creator));
    }
  }
  const templates = allTemplates.filter(
    (template) => handles.get(template.creator) === handle.toLowerCase(),
  );
  if (!templates.length) notFound();

  const creator = creatorDisplayName(templates[0].creator);
  const creatorProfile = await getProfile(templates[0].creator);

  return (
    <main className="mkt-page">
      <header className="mkt-header">
        <Link className="mkt-header-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={28} height={28} />
          Space<span>Craft</span>
        </Link>
        <nav className="mkt-header-nav">
          <Link className="mkt-header-link" href="/marketplace">
            ← Marketplace
          </Link>
        </nav>
      </header>

      <div className="mkt-hero">
        <p className="mkt-hero-eyebrow">Template creator</p>
        <h1>{creator}</h1>
        <p className="mkt-hero-sub">
          @{handles.get(templates[0].creator)} · {templates.length} template
          {templates.length === 1 ? "" : "s"} published
          {creatorProfile?.bio ? ` · ${creatorProfile.bio}` : ""}
        </p>
      </div>

      <ul className="mkt-gallery">
        {templates.map((template) => {
          const project = template.document as Project;
          return (
            <li key={template.id}>
              <Link className="mkt-tile" href={`/marketplace/${template.id}`}>
                <div className="mkt-tile-preview">
                  <SiteThumb
                    html={
                      template.previewHtml ??
                      exportPageToHtml(project, project.pages[0].id)
                    }
                    title={template.name}
                  />
                  <span
                    className={`mkt-tile-price${template.price === 0 ? " mkt-tile-price-free" : ""}`}
                  >
                    {template.price === 0 ? "Free" : `$${template.price}`}
                  </span>
                </div>
                <div className="mkt-tile-body">
                  <h3>{template.name}</h3>
                  <p className="mkt-tile-meta">
                    {template.category} · {project.pages.length} pages
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
