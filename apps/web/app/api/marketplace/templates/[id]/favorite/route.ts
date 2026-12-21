import { auth } from "@/auth";
import { getTemplate, toggleFavorite } from "@/lib/marketplace";

type Context = { params: Promise<{ id: string }> };

/** Ajoute/retire un template des favoris. */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  if (!getTemplate(id)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({ favorited: toggleFavorite(owner, id) });
}
