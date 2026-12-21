import type { Metadata } from "next";
import Link from "next/link";
import { exportPageToHtml } from "@spacecraft/components";
import type { Project } from "@spacecraft/studio-core";
import {
  creatorDisplayName,
  ensureMarketplaceSeeded,
  listTemplatesWithDocuments,
} from "@/lib/marketplace";
import "./marketplace-browser.css";
import MarketplaceBrowser from "./marketplace-browser";

export const metadata: Metadata = { title: "Marketplace - Space Craft" };

export default async function MarketplacePage() {
  ensureMarketplaceSeeded();
  const templates = listTemplatesWithDocuments({ sort: "newest" });

  // Aperçu réel : le premier page de chaque template, rendue en HTML statique.
  const items = templates.map((template) => {
    const project = template.document as Project;
    return {
      id: template.id,
      name: template.name,
      description: template.description,
      category: template.category,
      price: template.price,
      creator: creatorDisplayName(template.creator),
      pages: project.pages.length,
      previewHtml: exportPageToHtml(project, project.pages[0].id),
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

      <MarketplaceBrowser templates={items} />

      <footer className="mkt-footer">
        <p>Built in Haiti · Shipping worldwide</p>
        <p>Space Craft © {new Date().getFullYear()}</p>
      </footer>
    </main>
  );
}
