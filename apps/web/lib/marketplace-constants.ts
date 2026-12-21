/**
 * Constantes partagées entre serveur et client.
 * Ne jamais importer de code serveur (db, node:sqlite) depuis ce fichier.
 */
export const TEMPLATE_CATEGORIES = [
  "Business",
  "E-commerce",
  "Portfolio",
  "Restaurant",
  "Landing page",
  "Blog",
  "Agency",
  "Real estate",
  "SaaS",
  "Education",
] as const;

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];
