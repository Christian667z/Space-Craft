import { createTemplateProject } from "@spacecraft/components";
import { getDatabase } from "./db";

export { TEMPLATE_CATEGORIES } from "./marketplace-constants";
export type { TemplateCategory } from "./marketplace-constants";

export type TemplateStatus = "pending" | "approved" | "rejected";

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
  createdAt: string;
  updatedAt: string;
};

export type TemplateWithDocument = MarketplaceTemplate & { document: unknown };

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
  document: string;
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
  "id, creator, name, description, category, price, license, status, thumbnail, created_at, updated_at";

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

function creditCreatorEarning(
  purchaseId: string,
  creator: string,
  price: number,
): void {
  const creatorShare =
    Math.round(price * (1 - PLATFORM_COMMISSION_RATE) * 100) / 100;
  getDatabase()
    .prepare(
      "INSERT OR IGNORE INTO creator_earnings (id, creator, purchase_id, amount, status, created_at) VALUES (?, ?, ?, ?, 'available', ?)",
    )
    .run(
      newId("ear"),
      creator,
      purchaseId,
      creatorShare,
      new Date().toISOString(),
    );
}

/** Templates de démonstration (interface en anglais, cohérente partout). */
const DEMO_SEEDS = [
  {
    source: "restaurant",
    name: "Restaurant Classic",
    description: "Menu cards, WhatsApp ordering, warm atmosphere.",
    category: "Restaurant",
    price: 0,
    thumbnail: "linear-gradient(135deg, #111114, #F42902)",
  },
  {
    source: "showcase",
    name: "Agency Showcase",
    description: "Bold hero, service cards, clean footer.",
    category: "Agency",
    price: 19,
    thumbnail: "linear-gradient(135deg, #F42902, #FF8A5C)",
  },
  {
    source: "portfolio",
    name: "Developer Portfolio",
    description: "Intro, projects, gallery and contact.",
    category: "Portfolio",
    price: 29,
    thumbnail: "linear-gradient(135deg, #C6FB00, #111114)",
  },
] as const;

/** Remplit le marketplace de quelques templates de démonstration au premier lancement. */
export function ensureMarketplaceSeeded(): void {
  const database = getDatabase();
  const count = database
    .prepare("SELECT COUNT(*) AS n FROM templates")
    .get() as { n: number };
  if (Number(count.n) > 0) {
    // Uniformise la langue des descriptions de démonstration (anglais).
    for (const seed of DEMO_SEEDS) {
      database
        .prepare(
          "UPDATE templates SET description = ? WHERE id = ? AND creator = 'spacecraft'",
        )
        .run(seed.description, `tpl_seed_${seed.source}`);
    }
    return;
  }

  const now = new Date().toISOString();
  const insert = database.prepare(
    `INSERT INTO templates (id, creator, name, description, category, price, license, status, thumbnail, document, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const seeds = DEMO_SEEDS;

  for (const seed of seeds) {
    const project = createTemplateProject(seed.source);
    if (!project) continue;
    insert.run(
      `tpl_seed_${seed.source}`,
      "spacecraft",
      seed.name,
      seed.description,
      seed.category,
      seed.price,
      "commercial",
      "approved",
      seed.thumbnail,
      JSON.stringify(project),
      now,
      now,
    );
  }
}

export function listTemplates(filters: TemplateFilters = {}): MarketplaceTemplate[] {
  let sql = `SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE status = 'approved'`;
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
  const rows = getDatabase().prepare(sql).all(...params) as Omit<
    TemplateRow,
    "document"
  >[];
  return rows.map(rowToTemplate);
}

export function getTemplate(id: string): TemplateWithDocument | undefined {
  const row = getDatabase()
    .prepare(`SELECT * FROM templates WHERE id = ?`)
    .get(id) as TemplateRow | undefined;
  if (!row) return undefined;
  return {
    ...rowToTemplate(row),
    document: JSON.parse(row.document) as unknown,
  };
}

export function createTemplateSubmission(input: {
  creator: string;
  name: string;
  description: string;
  category: string;
  price: number;
  thumbnail?: string;
  projectDocument: unknown;
}): MarketplaceTemplate {
  const id = newId("tpl");
  const now = new Date().toISOString();
  getDatabase()
    .prepare(
      `INSERT INTO templates (id, creator, name, description, category, price, license, status, thumbnail, document, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.creator,
      input.name,
      input.description,
      input.category,
      input.price,
      "commercial",
      "pending",
      input.thumbnail ?? "linear-gradient(135deg, #C6FB00, #F42902)",
      JSON.stringify(input.projectDocument),
      now,
      now,
    );
  const created = getTemplate(id);
  if (!created) throw new Error("Template not found after insert");
  const { document: _document, ...meta } = created;
  return meta;
}

export function listTemplatesByCreator(creator: string): MarketplaceTemplate[] {
  const rows = getDatabase()
    .prepare(
      `SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE creator = ? ORDER BY created_at DESC`,
    )
    .all(creator) as Omit<TemplateRow, "document">[];
  return rows.map(rowToTemplate);
}

export function listTemplatesByStatus(status: TemplateStatus): MarketplaceTemplate[] {
  const rows = getDatabase()
    .prepare(
      `SELECT ${TEMPLATE_COLUMNS} FROM templates WHERE status = ? ORDER BY created_at ASC`,
    )
    .all(status) as Omit<TemplateRow, "document">[];
  return rows.map(rowToTemplate);
}

export function setTemplateStatus(id: string, status: TemplateStatus): boolean {
  const result = getDatabase()
    .prepare("UPDATE templates SET status = ?, updated_at = ? WHERE id = ?")
    .run(status, new Date().toISOString(), id);
  return Number(result.changes) > 0;
}

export function hasPurchased(owner: string, templateId: string): boolean {
  const row = getDatabase()
    .prepare(
      "SELECT id FROM purchases WHERE owner = ? AND template_id = ? AND status = 'completed' LIMIT 1",
    )
    .get(owner, templateId);
  return Boolean(row);
}

/**
 * Achète (ou réclame) un template.
 * - Gratuit : achat immédiatement complété.
 * - Payant : la demande est enregistrée en "pending_payment"
 *   jusqu'à l'intégration du paiement (Stripe).
 */
export function purchaseTemplate(
  owner: string,
  templateId: string,
): Purchase {
  const database = getDatabase();
  const template = getTemplate(templateId);
  if (!template || template.status !== "approved") {
    throw new Error("Template not available");
  }
  const existing = database
    .prepare(
      "SELECT * FROM purchases WHERE owner = ? AND template_id = ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(owner, templateId) as PurchaseRow | undefined;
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
  database
    .prepare(
      "INSERT INTO purchases (id, owner, template_id, price, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      purchase.id,
      purchase.owner,
      purchase.template_id,
      purchase.price,
      purchase.status,
      purchase.created_at,
    );
  if (purchase.status === "completed" && template.price > 0) {
    creditCreatorEarning(purchase.id, template.creator, template.price);
  }
  return rowToPurchase(purchase);
}

export function listPurchases(owner: string): Purchase[] {
  const rows = getDatabase()
    .prepare(
      `SELECT p.*, t.name AS template_name
       FROM purchases p LEFT JOIN templates t ON t.id = p.template_id
       WHERE p.owner = ? ORDER BY p.created_at DESC`,
    )
    .all(owner) as PurchaseRow[];
  return rows.map(rowToPurchase);
}

export function canUseTemplate(
  owner: string | null,
  template: TemplateWithDocument,
  admin: boolean,
): boolean {
  if (!owner) return false;
  if (admin || owner === template.creator) return true;
  return hasPurchased(owner, template.id);
}
