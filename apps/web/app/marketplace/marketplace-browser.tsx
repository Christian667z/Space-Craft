"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import TemplateThumb from "./template-thumb";

export type BrowserTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  creator: string;
  pages: number;
  previewHtml: string;
};

type Sort = "newest" | "price_asc" | "price_desc" | "name";
type PriceMode = "all" | "free" | "paid";

export default function MarketplaceBrowser({
  templates,
}: {
  templates: BrowserTemplate[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [priceMode, setPriceMode] = useState<PriceMode>("all");
  const [sort, setSort] = useState<Sort>("newest");

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = templates.filter((template) => {
      if (category !== "All" && template.category !== category) return false;
      if (priceMode === "free" && template.price > 0) return false;
      if (priceMode === "paid" && template.price === 0) return false;
      if (q) {
        const haystack =
          `${template.name} ${template.description} ${template.category}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    switch (sort) {
      case "price_asc":
        return [...list].sort((a, b) => a.price - b.price);
      case "price_desc":
        return [...list].sort((a, b) => b.price - a.price);
      case "name":
        return [...list].sort((a, b) => a.name.localeCompare(b.name));
      default:
        return list;
    }
  }, [templates, query, category, priceMode, sort]);

  return (
    <>
      <div className="mkt-controls">
        <div className="mkt-chips">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              className={`mkt-chip${category === item ? " mkt-chip-active" : ""}`}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
          <span className="mkt-chip-sep" aria-hidden="true" />
          {(
            [
              ["all", "All prices"],
              ["free", "Free"],
              ["paid", "Paid"],
            ] as [PriceMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className={`mkt-chip${priceMode === mode ? " mkt-chip-active" : ""}`}
              onClick={() => setPriceMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mkt-tools">
          <input
            className="mkt-tool-input"
            type="search"
            placeholder="Search templates…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="mkt-tool-input"
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            aria-label="Sort templates"
          >
            <option value="newest">Newest</option>
            <option value="name">Name</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="mkt-results-head">
        <p>
          {filtered.length} template{filtered.length === 1 ? "" : "s"}
        </p>
        {(category !== "All" || priceMode !== "all" || query) && (
          <button
            type="button"
            className="mkt-reset"
            onClick={() => {
              setCategory("All");
              setPriceMode("all");
              setQuery("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <ul className="mkt-gallery">
        {filtered.map((template) => (
          <li key={template.id}>
            <Link className="mkt-tile" href={`/marketplace/${template.id}`}>
              <div className="mkt-tile-preview">
                <TemplateThumb
                  html={template.previewHtml}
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
                  {template.category} · {template.pages} pages · by{" "}
                  {template.creator}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {!filtered.length && (
        <p className="mkt-empty">No templates match your filters.</p>
      )}
    </>
  );
}
