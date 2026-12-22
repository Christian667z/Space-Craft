import { getDb } from "./db";

export type ActivityItem = {
  id: string;
  at: string;
  text: string;
  kind: "project" | "site" | "purchase" | "template";
};

/** Activité réelle de l'utilisateur, agrégée depuis les tables existantes. */
export async function listActivity(
  owner: string,
  limit = 50,
): Promise<ActivityItem[]> {
  const db = await getDb();
  const items: ActivityItem[] = [];

  const projects = await db.all<{
    id: string;
    name: string;
    updated_at: string;
  }>(
    "SELECT id, name, updated_at FROM projects WHERE owner = ? ORDER BY updated_at DESC LIMIT ?",
    [owner, limit],
  );
  for (const project of projects) {
    items.push({
      id: `prj-${project.id}`,
      at: project.updated_at,
      text: `Project "${project.name}" updated`,
      kind: "project",
    });
  }

  const sites = await db.all<{
    slug: string;
    url: string;
    published_at: string;
  }>(
    "SELECT slug, url, published_at FROM published_sites WHERE owner = ? ORDER BY published_at DESC LIMIT ?",
    [owner, limit],
  );
  for (const site of sites) {
    items.push({
      id: `site-${site.slug}`,
      at: site.published_at,
      text: `Site ${site.url} published`,
      kind: "site",
    });
  }

  const purchases = await db.all<{
    id: string;
    created_at: string;
    template_name: string | null;
  }>(
    `SELECT p.id, p.created_at, t.name AS template_name
     FROM purchases p LEFT JOIN templates t ON t.id = p.template_id
     WHERE p.owner = ? ORDER BY p.created_at DESC LIMIT ?`,
    [owner, limit],
  );
  for (const purchase of purchases) {
    items.push({
      id: `pur-${purchase.id}`,
      at: purchase.created_at,
      text: `Template purchased: ${purchase.template_name ?? "unknown"}`,
      kind: "purchase",
    });
  }

  const templates = await db.all<{
    id: string;
    name: string;
    created_at: string;
  }>(
    "SELECT id, name, created_at FROM templates WHERE creator = ? ORDER BY created_at DESC LIMIT ?",
    [owner, limit],
  );
  for (const template of templates) {
    items.push({
      id: `tpl-${template.id}`,
      at: template.created_at,
      text: `Template submitted: ${template.name}`,
      kind: "template",
    });
  }

  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
