import type { Metadata } from "next";
import Link from "next/link";
import {
  ensureMarketplaceSeeded,
  listTemplates,
  TEMPLATE_CATEGORIES,
} from "@/lib/marketplace";
import "../dashboard/dashboard.css";
import "./marketplace.css";

export const metadata: Metadata = { title: "Marketplace - Space Craft" };

type SearchParams = {
  q?: string;
  category?: string;
  min?: string;
  max?: string;
  sort?: string;
};

function toNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  ensureMarketplaceSeeded();
  const params = await searchParams;
  const sort =
    params.sort === "price_asc" || params.sort === "price_desc"
      ? params.sort
      : "newest";
  const templates = listTemplates({
    q: params.q || undefined,
    category: params.category || undefined,
    min: toNumber(params.min),
    max: toNumber(params.max),
    sort,
  });

  return (
    <main className="dash">
      <header className="dash-header">
        <div className="dash-header-inner">
          <Link className="dash-logo" href="/">
            Space<span>Craft</span>
          </Link>
          <nav className="dash-nav">
            <Link className="btn btn-ghost btn-sm" href="/dashboard">
              Dashboard
            </Link>
            <Link className="btn btn-ghost btn-sm" href="/creator">
              Creator Studio
            </Link>
          </nav>
        </div>
      </header>

      <div className="dash-body">
        <div className="mkt-heading">
          <div className="mkt-head">
            <span className="mkt-eyebrow">Template library</span>
            <h1>Discover Templates</h1>
            <p>Find the perfect starting point for your next project.</p>
          </div>
          <div className="mkt-result-count" aria-live="polite">
            <strong>{templates.length}</strong>
            <span>{templates.length === 1 ? "template" : "templates"}</span>
          </div>
        </div>

        <form className="mkt-filters" action="/marketplace" method="get">
          <div className="mkt-search-wrap">
            <span aria-hidden="true">⌕</span>
            <input
              className="mkt-search"
              type="search"
              name="q"
              placeholder="Search templates..."
              defaultValue={params.q ?? ""}
            />
          </div>
          <div className="mkt-filter-fields">
            <select name="category" defaultValue={params.category ?? ""}>
              <option value="">All categories</option>
              {TEMPLATE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <input
              type="number"
              name="min"
              min={0}
              placeholder="Min $"
              defaultValue={params.min ?? ""}
            />
            <input
              type="number"
              name="max"
              min={0}
              placeholder="Max $"
              defaultValue={params.max ?? ""}
            />
            <select name="sort" defaultValue={sort}>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
            <button className="btn btn-primary btn-sm" type="submit">
              Apply filters
            </button>
          </div>
        </form>

        <nav className="mkt-categories" aria-label="Template categories">
          <Link
            className={`mkt-category${params.category ? "" : " mkt-category-active"}`}
            href="/marketplace"
          >
            All
          </Link>
          {TEMPLATE_CATEGORIES.slice(0, 8).map((category) => (
            <Link
              key={category}
              className={`mkt-category${params.category === category ? " mkt-category-active" : ""}`}
              href={`/marketplace?category=${encodeURIComponent(category)}${params.sort ? `&sort=${encodeURIComponent(params.sort)}` : ""}`}
            >
              {category}
            </Link>
          ))}
        </nav>

        {templates.length ? (
          <ul className="mkt-grid">
            {templates.map((template) => (
              <li key={template.id}>
                <Link className="mkt-card" href={`/marketplace/${template.id}`}>
                  <div
                    className="mkt-thumb"
                    style={
                      template.thumbnail.startsWith("linear-gradient")
                        ? { background: template.thumbnail }
                        : {
                            backgroundImage: `url(${template.thumbnail})`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                          }
                    }
                  >
                    <span className="mkt-category-badge">{template.category}</span>
                    <span
                      className={`mkt-price${template.price === 0 ? " mkt-price-free" : ""}`}
                    >
                      {template.price === 0 ? "Free" : `$${template.price}`}
                    </span>
                    <div className="mkt-browser" aria-hidden="true">
                          <div className="mkt-browser-bar">
                            <i />
                            <i />
                            <i />
                          </div>
                          <div className="mkt-browser-content">
                            <div className="mkt-browser-nav" />
                            <div className="mkt-browser-hero" />
                            <div className="mkt-browser-lines">
                              <i />
                              <i />
                            </div>
                            <div className="mkt-browser-grid">
                              <i />
                              <i />
                              <i />
                            </div>
                          </div>
                    </div>
                  </div>
                  <div className="mkt-card-body">
                    <div>
                          <h3>{template.name}</h3>
                          <p>{template.description}</p>
                    </div>
                    <div className="mkt-card-footer">
                          <span className="mkt-meta">by {template.creator}</span>
                          <span className="mkt-view">View template <b aria-hidden="true">↗</b></span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dash-empty">No templates match your filters.</p>
        )}
      </div>
    </main>
  );
}
