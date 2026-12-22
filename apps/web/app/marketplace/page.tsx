import type { Metadata } from "next";
import Link from "next/link";
import { exportPageToHtml } from "@spacecraft/components";
import type { Element, Project } from "@spacecraft/studio-core";
import { auth } from "@/auth";
import {
  creatorDisplayName,
  ensureMarketplaceSeeded,
  listFavoriteIds,
  listTemplatesWithDocuments,
} from "@/lib/marketplace";
import { enqueue } from "@/lib/jobs";
import { ensureTemplatePreviews } from "@/lib/preview";
import { getProfile } from "@/lib/profiles";
import "./marketplace-browser.css";
import MarketplaceBrowser from "./marketplace-browser";

export const metadata: Metadata = { title: "Marketplace - Space Craft" };

export default async function MarketplacePage() {
  await ensureMarketplaceSeeded();
  // Miniatures mises en cache, générées en arrière-plan (par lots).
  enqueue(() => ensureTemplatePreviews());
  const templates = await listTemplatesWithDocuments({ sort: "newest" });
  const session = await auth();
  const owner = session?.user?.email ?? null;
  const favoriteIds = owner ? await listFavoriteIds(owner) : [];
  const profile = owner ? await getProfile(owner) : undefined;
  const userName =
    profile?.displayName || session?.user?.name || owner?.split("@")[0] || "";
  const initials = userName.slice(0, 2).toUpperCase();

  // Aperçu réel : la première page de chaque template, rendue en HTML statique.
  const items = templates.map((template) => {
    const project = template.document as Project;
    const features: string[] = [];
    if (project.pages.length > 1) features.push("Multi-page");
    let form = false;
    let gallery = false;
    let animations = false;
    const walk = (element: Element) => {
      if (element.type === "form") form = true;
      if (element.type === "gallery") gallery = true;
      if ((element.animations ?? []).length) animations = true;
      for (const child of element.children ?? []) walk(child);
    };
    for (const page of project.pages) walk(page.root);
    if (form) features.push("Form");
    if (gallery) features.push("Gallery");
    if (animations) features.push("Animations");

    return {
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      price: template.price,
      creator: creatorDisplayName(template.creator),
      pages: project.pages.length,
      features,
      previewHtml:
        template.previewHtml ??
        exportPageToHtml(project, project.pages[0].id),
    };
  });

  return (
    <main className="mkt-page">
      <header className="mkt-header">
        <Link className="mkt-header-logo" href="/">
          <img src="/logo-spacecraft.webp" alt="" width={28} height={28} />
          Space<span>Craft</span>
        </Link>
        <nav className="mkt-header-nav">
          <Link
            className="mkt-header-link mkt-header-link-active"
            href="/marketplace"
          >
            Marketplace
          </Link>
          <Link className="mkt-header-link" href="/studio">
            Studio
          </Link>
          <Link className="mkt-header-link" href="/creator">
            Creator Studio
          </Link>
          <Link className="mkt-header-link" href="/dashboard">
            Dashboard
          </Link>
          {owner ? (
            <Link className="mkt-header-user" href="/dashboard">
              {profile?.avatarUrl ? (
                <img className="mkt-header-avatar" src={profile.avatarUrl} alt="" />
              ) : (
                <span className="mkt-header-avatar mkt-header-avatar-fallback">
                  {initials}
                </span>
              )}
              {userName}
            </Link>
          ) : (
            <Link className="mkt-header-link" href="/signin">
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <div className="mkt-hero">
        <p className="mkt-hero-eyebrow">Space Craft Marketplace</p>
        <h1>
          Templates that ship <span className="mkt-hero-hl">real code</span>.
        </h1>
        <p className="mkt-hero-sub">
          Every template is a complete multi-page site. Pick one, customize it
          in the studio, host it anywhere.
        </p>
      </div>

      <MarketplaceBrowser
        templates={items}
        favoriteIds={favoriteIds}
        signedIn={Boolean(owner)}
      />

      <footer className="mkt-footer">
        <p>Built in Haiti · Shipping worldwide</p>
        <p>Space Craft © {new Date().getFullYear()}</p>
      </footer>
    </main>
  );
}
