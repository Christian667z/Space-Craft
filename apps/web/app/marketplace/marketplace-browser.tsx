"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import "./marketplace-browser.css";

export type BrowserTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  thumbnail: string;
  creator: string;
};

type Sort = "newest" | "price_asc" | "price_desc";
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
        const haystack = `${template.name} ${template.description}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    if (sort === "price_asc") return [...list].sort((a, b) => a.price - b.price);
    if (sort === "price_desc") return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [templates, query, category, priceMode, sort]);

  // Inclinaison 3D légère suivant la souris.
  const tilt = (event: MouseEvent<HTMLAnchorElement>) => {
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`);
    card.style.setProperty("--ry", `${(x * 6).toFixed(2)}deg`);
  };

  const untilt = (event: MouseEvent<HTMLAnchorElement>) => {
    event.currentTarget.style.setProperty("--rx", "0deg");
    event.currentTarget.style.setProperty("--ry", "0deg");
  };

  return (
    <>
      <div className="mkt-toolbar">
        <input
          className="mkt-search"
          type="search"
          placeholder="Search templates..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          className="mkt-select"
          value={sort}
          onChange={(event) => setSort(event.target.value as Sort)}
          aria-label="Sort templates"
        >
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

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

      <p className="mkt-count">
        {filtered.length} template{filtered.length === 1 ? "" : "s"}
      </p>

      <ul className="mkt-grid">
        {filtered.map((template) => (
          <li key={template.id}>
            <Link
              className="mkt-card"
              href={`/marketplace/${template.id}`}
              onMouseMove={tilt}
              onMouseLeave={untilt}
            >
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
                <span
                  className={`mkt-price${template.price === 0 ? " mkt-price-free" : ""}`}
                >
                  {template.price === 0 ? "Free" : `$${template.price}`}
                </span>
              </div>
              <div className="mkt-card-body">
                <h3>{template.name}</h3>
                <p>{template.description}</p>
                <span className="mkt-meta">
                  {template.category} · by {template.creator}
                </span>
              </div>
            </Link>
          </li>
        ))}

        <li>
          <Link className="mkt-card mkt-card-cta" href="/creator">
            <span className="mkt-cta-glyph">✷</span>
            <h3>Become a Creator</h3>
            <p>Publish your own templates and keep 80% on every sale.</p>
            <span className="mkt-cta-link">Open Creator Studio →</span>
          </Link>
        </li>
      </ul>

      {!filtered.length && (
        <p className="dash-empty">No templates match your filters.</p>
      )}
    </>
  );
}
