import type { Metadata } from "next";
import Link from "next/link";
import { ensureMarketplaceSeeded, listTemplates } from "@/lib/marketplace";
import "../dashboard/dashboard.css";
import "./marketplace.css";
import MarketplaceBrowser from "./marketplace-browser";

export const metadata: Metadata = { title: "Marketplace - Space Craft" };

export default async function MarketplacePage() {
  ensureMarketplaceSeeded();
  const templates = listTemplates({ sort: "newest" });

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <Link className="btn btn-ghost btn-sm" href="/marketplace">
              Marketplace
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/creator">
              Creator Studio
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/studio">
              Studio
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <div className="mkt-head">
          <h1>Discover Templates</h1>
          <p>Find the perfect template for your next project.</p>
        </div>

        <MarketplaceBrowser
          templates={templates.map((template) => ({
            id: template.id,
            name: template.name,
            description: template.description,
            category: template.category,
            price: template.price,
            thumbnail: template.thumbnail,
            creator: template.creator,
          }))}
        />
      </div>
    </main>
  );
}
