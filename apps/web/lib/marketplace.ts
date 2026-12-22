import {
  completeSite,
  createElementFromType,
  createPreset,
  createTemplateProject,
} from "@spacecraft/components";
import { createProject, type Element, type Project } from "@spacecraft/studio-core";
import { getDb } from "./db";
import { getProfile } from "./profiles";

export { TEMPLATE_CATEGORIES } from "./marketplace-constants";
export type { TemplateCategory } from "./marketplace-constants";

export type TemplateStatus = "draft" | "pending" | "approved" | "rejected";

export type MarketplaceTemplate = {
  id: string;
  creator: string;
  name: string;
  description: string;
  category: string;
  price: number;
  license: string;
  status: TemplateStatus;
  thumbnail: string;
  tags: string[];
  /** Raison du rejet (si status = rejected). */
  reviewNote?: string;
  /** Miniature HTML mise en cache. */
  previewHtml?: string;
  createdAt: string;
  updatedAt: string;
};

export type TemplateWithDocument = MarketplaceTemplate & {
  document: unknown;
  /** Miniature HTML mise en cache (première page rendue). */
  previewHtml?: string;
};

export type Purchase = {
  id: string;
  owner: string;
  templateId: string;
  templateName?: string;
  price: number;
  status: "completed" | "pending_payment";
  createdAt: string;
};

export type TemplateFilters = {
  q?: string;
  category?: string;
  min?: number;
  max?: number;
  sort?: "newest" | "price_asc" | "price_desc";
};

type TemplateRow = {
  id: string;
  creator: string;
  name: string;
  description: string;
  category: string;
  price: number;
  license: string;
  status: TemplateStatus;
  thumbnail: string;
  tags: string | null;
  review_note: string | null;
  document: string;
  preview_html: string | null;
  created_at: string;
  updated_at: string;
};

type PurchaseRow = {
  id: string;
  owner: string;
  template_id: string;
  price: number;
  status: "completed" | "pending_payment";
  created_at: string;
  template_name?: string;
};

const TEMPLATE_COLUMNS =
  "id, creator, name, description, category, price, license, status, thumbnail, tags, review_note, preview_html, created_at, updated_at";

function rowToTemplate(row: Omit<TemplateRow, "document">): MarketplaceTemplate {
  return {
    id: row.id,
    creator: row.creator,
    name: row.name,
    description: row.description,
    category: row.category,
    price: row.price,
    license: row.license,
    status: row.status,
    thumbnail: row.thumbnail,
    tags: row.tags ? (JSON.parse(row.tags) as string[]) : [],
    reviewNote: row.review_note ?? undefined,
    previewHtml: row.preview_html ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToPurchase(row: PurchaseRow): Purchase {
  return {
    id: row.id,
    owner: row.owner,
    templateId: row.template_id,
    templateName: row.template_name,
    price: row.price,
    status: row.status,
    createdAt: row.created_at,
  };
}

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Part prélevée par Space Craft sur chaque vente de template. */
export const PLATFORM_COMMISSION_RATE = 0.2;

async function creditCreatorEarning(
  purchaseId: string,
  creator: string,
  price: number,
): Promise<void> {
  const creatorShare =
    Math.round(price * (1 - PLATFORM_COMMISSION_RATE) * 100) / 100;
  const db = await getDb();
  await db.run(
    "INSERT INTO creator_earnings (id, creator, purchase_id, amount, status, created_at) VALUES (?, ?, ?, ?, 'available', ?) ON CONFLICT(purchase_id) DO NOTHING",
    [newId("ear"), creator, purchaseId, creatorShare, new Date().toISOString()],
  );
}

/** Propriétaire des templates de démonstration : le compte de Space. */
const SEED_CREATOR_EMAIL =
  process.env.SEED_CREATOR_EMAIL ?? "aristhenesainvilusvladimiranto@gmail.com";

/** Nom public du créateur (au lieu de l'email). */
export function creatorDisplayName(creator: string): string {
  return creator === SEED_CREATOR_EMAIL ? "Space" : creator;
}

type SeedSpec = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  thumbnail: string;
  build: () => Project;
};

function findFirst(element: Element, type: string): Element | undefined {
  if (element.type === type) return element;
  for (const child of element.children ?? []) {
    const found = findFirst(child, type);
    if (found) return found;
  }
  return undefined;
}

type HeroOverride = {
  heading?: string;
  text?: string;
  background?: string;
  headingColor?: string;
  textColor?: string;
  buttonBackground?: string;
  buttonColor?: string;
};

/** Personnalise la première section d'une page pour lui donner son identité. */
function customizeHero(root: Element, hero: HeroOverride): void {
  const section = root.children?.find((child) => child.type === "section");
  if (!section) return;
  if (hero.background) section.styles.base.backgroundColor = hero.background;

  const heading = findFirst(section, "heading");
  if (heading) {
    if (hero.heading) heading.props.text = hero.heading;
    if (hero.headingColor) heading.styles.base.color = hero.headingColor;
  }
  const paragraph = findFirst(section, "text");
  if (paragraph) {
    if (hero.text) paragraph.props.text = hero.text;
    if (hero.textColor) paragraph.styles.base.color = hero.textColor;
  }
  const button = findFirst(section, "button");
  if (button) {
    if (hero.buttonBackground) button.styles.base.backgroundColor = hero.buttonBackground;
    if (hero.buttonColor) button.styles.base.color = hero.buttonColor;
  }
}

/** Compose une page complète à partir de sections prédéfinies + footer. */
function composeProject(
  name: string,
  title: string,
  description: string,
  sectionIds: string[],
  hero?: HeroOverride,
): Project {
  const project = createProject(name);
  const page = project.pages[0];
  page.title = title;
  page.description = description;
  const nav = createElementFromType("nav");
  nav.props = {
    brand: name,
    links: [
      { label: "Home", href: "/" },
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
  };
  const sections = sectionIds
    .map((id) => createPreset(id))
    .filter((element): element is Element => Boolean(element));
  const footer = createElementFromType("footer");
  footer.props = {
    text: `${name} - made with Space Craft`,
    copyright: `© 2026 ${name}`,
  };
  page.root.children = [nav, ...sections, footer];
  if (hero) customizeHero(page.root, hero);
  return completeSite(project, name);
}

/** Catalogue de démonstration (12 templates, interface en anglais). */
const DEMO_SEEDS: SeedSpec[] = [
  {
    id: "tpl_seed_restaurant",
    name: "Restaurant Classic",
    description: "Menu cards, WhatsApp ordering, warm atmosphere.",
    category: "Restaurant",
    price: 39,
    thumbnail: "linear-gradient(135deg, #111114, #F42902)",
    build: () => createTemplateProject("restaurant") as Project,
  },
  {
    id: "tpl_seed_showcase",
    name: "Agency Showcase",
    description: "Bold hero, service cards, clean footer.",
    category: "Agency",
    price: 19,
    thumbnail: "linear-gradient(135deg, #F42902, #FF8A5C)",
    build: () => createTemplateProject("showcase") as Project,
  },
  {
    id: "tpl_seed_portfolio",
    name: "Developer Portfolio",
    description: "Intro, projects, gallery and contact.",
    category: "Portfolio",
    price: 29,
    thumbnail: "linear-gradient(135deg, #C6FB00, #111114)",
    build: () => createTemplateProject("portfolio") as Project,
  },
  {
    id: "tpl_seed_saas",
    name: "SaaS Launch",
    description: "Product hero, feature cards, pricing-ready layout.",
    category: "SaaS",
    price: 29,
    thumbnail: "linear-gradient(135deg, #111114, #C6FB00)",
    build: () => createTemplateProject("saas") as Project,
  },
  {
    id: "tpl_seed_blog",
    name: "The Signal Blog",
    description: "Editorial magazine grid with categories.",
    category: "Blog",
    price: 19,
    thumbnail: "linear-gradient(135deg, #FDFDFF, #F42902)",
    build: () => createTemplateProject("blog") as Project,
  },
  {
    id: "tpl_seed_realestate",
    name: "Lakay Realty",
    description: "Dark hero, property listings with prices.",
    category: "Real estate",
    price: 39,
    thumbnail: "linear-gradient(135deg, #111114, #6B6B76)",
    build: () => createTemplateProject("realestate") as Project,
  },
  {
    id: "tpl_seed_school",
    name: "Nouvelle Ecole",
    description: "Bright hero, school programs, admissions CTA.",
    category: "Education",
    price: 19,
    thumbnail: "linear-gradient(135deg, #C6FB00, #FDFDFF)",
    build: () => createTemplateProject("school") as Project,
  },
  {
    id: "tpl_seed_startup",
    name: "Startup Landing",
    description: "Hero, services, pricing, FAQ and CTA - ready to launch.",
    category: "Landing page",
    price: 9,
    thumbnail: "linear-gradient(135deg, #F42902, #111114)",
    build: () =>
      composeProject(
        "Startup Landing",
        "Launch your startup",
        "A complete landing page for your next product.",
        ["hero-centered", "services", "pricing", "faq", "cta"],
        {
          heading: "Launch in a weekend, not a quarter.",
          text: "Product story, pricing and FAQ - everything a startup needs.",
          background: "#111114",
          headingColor: "#FDFDFF",
          textColor: "#B9B9C3",
          buttonBackground: "#C6FB00",
          buttonColor: "#111114",
        },
      ),
  },
  {
    id: "tpl_seed_consultant",
    name: "Consultant One-Pager",
    description: "Split hero, about and contact - perfect for freelancers.",
    category: "Business",
    price: 0,
    thumbnail: "linear-gradient(135deg, #F4F4F7, #F42902)",
    build: () =>
      composeProject(
        "Consultant One-Pager",
        "Your name - Consultant",
        "Strategy, design and delivery for ambitious teams.",
        ["hero-split", "about", "contact"],
        {
          heading: "Design faster. Ship further.",
          text: "Strategy, design and delivery for ambitious teams.",
        },
      ),
  },
  {
    id: "tpl_seed_product",
    name: "Product Promo",
    description: "Bold hero, pricing, testimonials and FAQ.",
    category: "Business",
    price: 19,
    thumbnail: "linear-gradient(135deg, #C6FB00, #F42902)",
    build: () =>
      composeProject(
        "Product Promo",
        "Meet your new favorite product",
        "One clear promise, proof and a simple price.",
        ["hero-centered", "pricing", "testimonials", "faq"],
        {
          heading: "The last tool your team will switch to.",
          text: "One clear promise, proof and a simple price.",
          background: "#F42902",
          headingColor: "#FDFDFF",
          textColor: "#FFE0D8",
          buttonBackground: "#C6FB00",
          buttonColor: "#111114",
        },
      ),
  },
  {
    id: "tpl_seed_event",
    name: "Event Night",
    description: "Event hero, story, contact and call to action.",
    category: "Business",
    price: 0,
    thumbnail: "linear-gradient(135deg, #111114, #F42902)",
    build: () =>
      composeProject(
        "Event Night",
        "Space Night - live music",
        "An evening of kompa, food and friends.",
        ["hero-centered", "about", "contact", "cta"],
        {
          heading: "Space Night · live kompa",
          text: "An evening of kompa, food and friends in Port-au-Prince.",
          background: "#C6FB00",
          headingColor: "#111114",
          textColor: "#33333A",
          buttonBackground: "#111114",
          buttonColor: "#C6FB00",
        },
      ),
  },
  {
    id: "tpl_seed_church",
    name: "Community Church",
    description: "Welcome hero, about and contact sections.",
    category: "Business",
    price: 0,
    thumbnail: "linear-gradient(135deg, #FDFDFF, #C6FB00)",
    build: () =>
      composeProject(
        "Community Church",
        "Welcome home",
        "A community of faith, hope and service.",
        ["hero-centered", "about", "contact"],
        {
          heading: "A place to belong.",
          text: "A community of faith, hope and service - everyone is welcome.",
          background: "#F4F4F7",
          headingColor: "#111114",
          textColor: "#6B6B76",
          buttonBackground: "#F42902",
          buttonColor: "#FDFDFF",
        },
      ),
  },
];

let marketplaceSeeded = false;

/**
 * Met à jour les templates de démonstration (idempotent par processus).
 * Le marketplace de démonstration appartient au compte de Space.
 */
export async function ensureMarketplaceSeeded(): Promise<void> {
  if (marketplaceSeeded) return;
  marketplaceSeeded = true;

  const database = await getDb();
  // Les anciens seeds système passent sous le compte de Space.
  await database.run(
    "UPDATE templates SET creator = ? WHERE creator = 'spacecraft'",
    [SEED_CREATOR_EMAIL],
  );

  const now = new Date().toISOString();
  for (const seed of DEMO_SEEDS) {
    await database.run(
      `INSERT INTO templates (id, creator, name, description, category, price, license, status, thumbnail, document, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         description = excluded.description,
         category = excluded.category,
         price = excluded.price,
         thumbnail = excluded.thumbnail,
         document = excluded.document,
         preview_html = NULL,
         updated_at = excluded.updated_at`,
      [
        seed.id,
        SEED_CREATOR_EMAIL,
        seed.name,
        seed.description,
        seed.category,
        seed.price,
        "commercial",
        "approved",
        seed.thumbnail,
        JSON.stringify(seed.build()),
        now,
        now,
      ],
    );
  }
}

function buildTemplateQuery(
  filters: TemplateFilters,
  withDocument: boolean,
): { sql: string; params: (string | number)[] } {
  let sql = `SELECT ${withDocument ? "*" : TEMPLATE_COLUMNS} FROM templates WHERE status = 'approved'`;
  const params: (string | number)[] = [];
  if (filters.q) {
    sql += " AND (name LIKE ? OR description LIKE ?)";
    params.push(`%${filters.q}%`, `%${filters.q}%`);
  }
  if (filters.category) {
    sql += " AND category = ?";
    params.push(filters.category);
  }
  if (filters.min !== undefined) {
    sql += " AND price >= ?";
    params.push(filters.min);
  }
  if (filters.max !== undefined) {
    sql += " AND price <= ?";
    params.push(filters.max);
  }
  switch (filters.sort) {
    case "price_asc":
      sql += " ORDER BY price ASC";
      break;
    case "price_desc":
      sql += " ORDER BY price DESC";
      break;
    default:
      sql += " ORDER BY created_at DESC";
  }
  return { sql, params };
}

export async function listTemplates(
  filters: TemplateFilters = {},
): Promise<MarketplaceTemplate[]> {
  const { sql, params } = buildTemplateQuery(filters, false);
  const db = await getDb();
  const rows = await db.all<Omit<TemplateRow, "document">>(sql, params);
  return rows.map(rowToTemplate);
}

/** Comme listTemplates, mais avec le document complet (aperçus, miniatures réelles). */
export async function listTemplatesWithDocuments(
  filters: TemplateFilters = {},
): Promise<TemplateWithDocument[]> {
  const { sql, params } = buildTemplateQuery(filters, true);
  const db = await getDb();
  const rows = await db.all<TemplateRow>(sql, params);
  return rows.map((row) => ({
    ...rowToTemplate(row),
    document: JSON.parse(row.document) as unknown,
    previewHtml: row.preview_html ?? undefined,
  }));
}

export async function getTemplate(
  id: string,
): Promise<TemplateWithDocument | undefined> {
  const db = await getDb();
  const row = await db.get<TemplateRow>("SELECT * FROM templates WHERE id = ?", [
    id,
  ]);
  if (!row) return undefined;
  return {
    ...rowToTemplate(row),
    document: JSON.parse(row.document) as unknown,
    previewHtml: row.preview_html ?? undefined,
  };
}

export async function createTemplateSubmission(input: {
  creator: string;
  name: string;
  description: string;
  category: string;
  price: number;
  license?: string;
  tags?: string[];
  status?: "draft" | "pending";
  thumbnail?: string;
  previewHtml?: string;
  projectDocument: unknown;
}): Promise<MarketplaceTemplate> {
  const id = newId("tpl");
  const now = new Date().toISOString();
  const db = await getDb();
  await db.run(
    `INSERT INTO templates (id, creator, name, description, category, price, license, status, thumbnail, tags, document, preview_html, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.creator,
      input.name,
      input.description,
      input.category,
      input.price,
      input.license ?? "commercial",
      input.status ?? "pending",
      input.thumbnail ?? "linear-gradient(135deg, #C6FB00, #F42902)",
      JSON.stringify(input.tags ?? []),
      JSON.stringify(input.projectDocument),
      input.previewHtml ?? null,
      now,
      now,
    ],
  );
  const created = await getTemplate(id);
  if (!created) throw new Error("Template not found after insert");
  const { document: _document, ...meta } = created;
  return meta;
}

export async function listTemplatesByCreator(
  creator: string,
): Promise<MarketplaceTemplate[]> {
  const db = await getDb();
  const rows = await db.all<Omit<TemplateRow, "document">>(
    `SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE creator = ? ORDER BY created_at DESC`,
    [creator],
  );
  return rows.map(rowToTemplate);
}

export async function listTemplatesByStatus(
  status: TemplateStatus,
): Promise<MarketplaceTemplate[]> {
  const db = await getDb();
  const rows = await db.all<Omit<TemplateRow, "document">>(
    `SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE status = ? ORDER BY created_at ASC`,
    [status],
  );
  return rows.map(rowToTemplate);
}

export async function setTemplateStatus(
  id: string,
  status: TemplateStatus,
  note?: string,
): Promise<boolean> {
  const db = await getDb();
  const result = await db.run(
    "UPDATE templates SET status = ?, review_note = ?, updated_at = ? WHERE id = ?",
    [status, note ?? null, new Date().toISOString(), id],
  );
  return result.changes > 0;
}

/** Nombre de ventes complétées d'un créateur. */
export async function countCreatorSales(creator: string): Promise<number> {
  const db = await getDb();
  const row = await db.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM purchases p
     JOIN templates t ON t.id = p.template_id
     WHERE t.creator = ? AND p.status = 'completed'`,
    [creator],
  );
  return Number(row?.n ?? 0);
}

/** Supprime un template du créateur (brouillon ou refusé uniquement). */
export async function deleteCreatorTemplate(
  creator: string,
  id: string,
): Promise<boolean> {
  const database = await getDb();
  const row = await database.get<{ status: string }>(
    "SELECT status FROM templates WHERE id = ? AND creator = ?",
    [id, creator],
  );
  if (!row) return false;
  if (row.status === "approved" || row.status === "pending") return false;
  await database.run("DELETE FROM templates WHERE id = ?", [id]);
  return true;
}

/** Duplique un template en brouillon privé. */
export async function duplicateCreatorTemplate(
  creator: string,
  id: string,
): Promise<MarketplaceTemplate | undefined> {
  const template = await getTemplate(id);
  if (!template || template.creator !== creator) return undefined;
  const copyId = newId("tpl");
  const now = new Date().toISOString();
  const db = await getDb();
  await db.run(
    `INSERT INTO templates (id, creator, name, description, category, price, license, status, thumbnail, tags, document, preview_html, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)`,
    [
      copyId,
      creator,
      `${template.name} (copy)`,
      template.description,
      template.category,
      template.price,
      template.license,
      template.thumbnail,
      JSON.stringify(template.tags),
      JSON.stringify(template.document),
      template.previewHtml ?? null,
      now,
      now,
    ],
  );
  const created = await getTemplate(copyId);
  if (!created) return undefined;
  const { document: _document, ...meta } = created;
  return meta;
}

export async function hasPurchased(
  owner: string,
  templateId: string,
): Promise<boolean> {
  const db = await getDb();
  const row = await db.get(
    "SELECT id FROM purchases WHERE owner = ? AND template_id = ? AND status = 'completed' LIMIT 1",
    [owner, templateId],
  );
  return Boolean(row);
}

/**
 * Achète (ou réclame) un template.
 * - Gratuit : achat immédiatement complété.
 * - Payant : la demande est enregistrée en "pending_payment"
 *   jusqu'à l'intégration du paiement (Stripe).
 */
export async function purchaseTemplate(
  owner: string,
  templateId: string,
): Promise<Purchase> {
  const database = await getDb();
  const template = await getTemplate(templateId);
  if (!template || template.status !== "approved") {
    throw new Error("Template not available");
  }
  const existing = await database.get<PurchaseRow>(
    "SELECT * FROM purchases WHERE owner = ? AND template_id = ? ORDER BY created_at DESC LIMIT 1",
    [owner, templateId],
  );
  if (existing) {
    return rowToPurchase({ ...existing, template_name: template.name });
  }
  const simulation = process.env.PAYMENT_SIMULATION === "1";
  const purchase: PurchaseRow = {
    id: newId("pur"),
    owner,
    template_id: templateId,
    price: template.price,
    status:
      template.price > 0 && !simulation ? "pending_payment" : "completed",
    created_at: new Date().toISOString(),
    template_name: template.name,
  };
  await database.run(
    "INSERT INTO purchases (id, owner, template_id, price, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [
      purchase.id,
      purchase.owner,
      purchase.template_id,
      purchase.price,
      purchase.status,
      purchase.created_at,
    ],
  );
  if (purchase.status === "completed" && template.price > 0) {
    await creditCreatorEarning(purchase.id, template.creator, template.price);
  }
  return rowToPurchase(purchase);
}

export async function listFavoriteIds(owner: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.all<{ template_id: string }>(
    "SELECT template_id FROM favorites WHERE owner = ?",
    [owner],
  );
  return rows.map((row) => row.template_id);
}

/** Définit l'état d'un favori (idempotent). Retourne l'état final. */
export async function setFavorite(
  owner: string,
  templateId: string,
  favorited: boolean,
): Promise<boolean> {
  const db = await getDb();
  if (favorited) {
    await db.run(
      "INSERT INTO favorites (owner, template_id, created_at) VALUES (?, ?, ?) ON CONFLICT(owner, template_id) DO NOTHING",
      [owner, templateId, new Date().toISOString()],
    );
  } else {
    await db.run("DELETE FROM favorites WHERE owner = ? AND template_id = ?", [
      owner,
      templateId,
    ]);
  }
  return favorited;
}

/** Ajoute ou retire un favori. Retourne l'état final. */
export async function toggleFavorite(
  owner: string,
  templateId: string,
): Promise<boolean> {
  const db = await getDb();
  const existing = await db.get(
    "SELECT template_id FROM favorites WHERE owner = ? AND template_id = ?",
    [owner, templateId],
  );
  if (existing) {
    await db.run("DELETE FROM favorites WHERE owner = ? AND template_id = ?", [
      owner,
      templateId,
    ]);
    return false;
  }
  await db.run(
    "INSERT INTO favorites (owner, template_id, created_at) VALUES (?, ?, ?)",
    [owner, templateId, new Date().toISOString()],
  );
  return true;
}

/** Handle public d'un créateur : le handle réel du profil, sinon l'email local. */
export async function creatorHandle(creator: string): Promise<string> {
  const profile = await getProfile(creator);
  if (profile?.handle) return profile.handle;
  return creator.split("@")[0].toLowerCase();
}

export async function listTemplatesByCreatorHandle(
  handle: string,
): Promise<MarketplaceTemplate[]> {
  const all = await listTemplates();
  const result: MarketplaceTemplate[] = [];
  for (const template of all) {
    if ((await creatorHandle(template.creator)) === handle.toLowerCase()) {
      result.push(template);
    }
  }
  return result;
}

export async function listPurchases(owner: string): Promise<Purchase[]> {
  const db = await getDb();
  const rows = await db.all<PurchaseRow>(
    `SELECT p.*, t.name AS template_name
     FROM purchases p LEFT JOIN templates t ON t.id = p.template_id
     WHERE p.owner = ? ORDER BY p.created_at DESC`,
    [owner],
  );
  return rows.map(rowToPurchase);
}

export async function canUseTemplate(
  owner: string | null,
  template: TemplateWithDocument,
  admin: boolean,
): Promise<boolean> {
  if (!owner) return false;
  if (admin || owner === template.creator) return true;
  return hasPurchased(owner, template.id);
}
