import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin";
import {
  canUseTemplate,
  getTemplate,
  hasPurchased,
} from "@/lib/marketplace";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const template = await getTemplate(id);
  if (!template) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const session = await auth();
  const owner = session?.user?.email ?? null;
  const admin = await isAdmin(owner);
  const purchased = owner ? await hasPurchased(owner, id) : false;
  const canUse = await canUseTemplate(owner, template, admin);

  if (template.status !== "approved" && !admin && owner !== template.creator) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return Response.json({
    template: {
      id: template.id,
      creator: template.creator,
      name: template.name,
      description: template.description,
      category: template.category,
      price: template.price,
      license: template.license,
      thumbnail: template.thumbnail,
      // Le document éditable (le vrai produit) n'est livré qu'avec un droit d'usage.
      document: canUse ? template.document : null,
    },
    purchased,
    canUse,
  });
}
