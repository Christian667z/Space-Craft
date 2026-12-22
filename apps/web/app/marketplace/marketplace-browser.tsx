"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import SiteThumb from "../components/site-thumb";

export type BrowserTemplate = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  creator: string;
  pages: number;
  features: string[];
  previewHtml: string;
};

type Sort = "newest" | "price_asc" | "price_desc" | "name";
type PriceMode = "all" | "free" | "paid";

const FEATURE_FILTERS = ["Multi-page", "Form", "Gallery", "Animations"];

export default function MarketplaceBrowser({
  templates,
  favoriteIds,
  signedIn,
}: {
  templates: BrowserTemplate[];
  favoriteIds: string[];
  signedIn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [priceMode, setPriceMode] = useState<PriceMode>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [features, setFeatures] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>(favoriteIds);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates],
  );

  const toggleFeature = (feature: string) => {
    setFeatures((current) =>
      current.includes(feature)
        ? current.filter((item) => item !== feature)
        : [...current, feature],
    );
  };

  const applyFavorite = (id: string, favorited: boolean) => {
    setFavorites((current) =>
      favorited
        ? current.includes(id)
          ? current
          : [...current, id]
        : current.filter((item) => item !== id),
    );
  };

  const toggleFavorite = async (id: string) => {
    if (!signedIn) {
      window.location.href = "/signin";
      return;
    }
    const wasFavorited = favorites.includes(id);
    const next = !wasFavorited;
    applyFavorite(id, next); // mise à jour optimiste
    try {
      const response = await fetch(
        `/api/marketplace/templates/${id}/favorite`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          // État désiré (idempotent) plutôt qu'une bascule.
          body: JSON.stringify({ favorited: next }),
        },
      );
      if (!response.ok) throw new Error("favorite failed");
      const data = (await response.json()) as { favorited: boolean };
      applyFavorite(id, data.favorited);
    } catch {
      applyFavorite(id, wasFavorited); // restaure l'état réel en cas d'échec
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = templates.filter((template) => {
      if (category !== "All" && template.category !== category) return false;
      if (priceMode === "free" && template.price > 0) return false;
      if (priceMode === "paid" && template.price === 0) return false;
      if (favoritesOnly && !favorites.includes(template.id)) return false;
      if (
        features.length &&
        !features.every((feature) => template.features.includes(feature))
      ) {
        return false;
      }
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
  }, [
    templates,
    query,
    category,
    priceMode,
    sort,
    features,
    favorites,
    favoritesOnly,
  ]);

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
          <span className="mkt-chip-sep" aria-hidden="true" />
          {FEATURE_FILTERS.map((feature) => (
            <button
              key={feature}
              type="button"
              className={`mkt-chip${features.includes(feature) ? " mkt-chip-active" : ""}`}
              onClick={() => toggleFeature(feature)}
            >
              {feature}
            </button>
          ))}
          <button
            type="button"
            className={`mkt-chip${favoritesOnly ? " mkt-chip-active" : ""}`}
            onClick={() => setFavoritesOnly((value) => !value)}
          >
            ♥ Favorites
          </button>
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
        {(category !== "All" ||
          priceMode !== "all" ||
          query ||
          features.length ||
          favoritesOnly) && (
          <button
            type="button"
            className="mkt-reset"
            onClick={() => {
              setCategory("All");
              setPriceMode("all");
              setQuery("");
              setFeatures([]);
              setFavoritesOnly(false);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <ul className="mkt-gallery">
        {filtered.map((template) => (
          <li key={template.id}>
            <div className="mkt-tile">
              <Link
                className="mkt-tile-preview"
                href={`/marketplace/${template.id}`}
              >
                <SiteThumb html={template.previewHtml} title={template.name} />
                <span
                  className={`mkt-tile-price${template.price === 0 ? " mkt-tile-price-free" : ""}`}
                >
                  {template.price === 0 ? "Free" : `$${template.price}`}
                </span>
              </Link>
              <button
                type="button"
                className={`mkt-fav${favorites.includes(template.id) ? " mkt-fav-active" : ""}`}
                title={
                  favorites.includes(template.id)
                    ? "Remove from favorites"
                    : "Add to favorites"
                }
                onClick={() => void toggleFavorite(template.id)}
              >
                {favorites.includes(template.id) ? "♥" : "♡"}
              </button>
              <div className="mkt-tile-body">
                <Link
                  className="mkt-tile-title-link"
                  href={`/marketplace/${template.id}`}
                >
                  <h3>{template.name}</h3>
                </Link>
                <p className="mkt-tile-meta">
                  {template.category} · {template.pages} pages · by{" "}
                  {template.creator}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {!filtered.length && (
        <p className="mkt-empty">No templates match your filters.</p>
      )}
    </>
  );
}
