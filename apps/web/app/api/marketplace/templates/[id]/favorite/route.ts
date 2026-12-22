import { auth } from "@/auth";
import { getTemplate, setFavorite, toggleFavorite } from "@/lib/marketplace";

type Context = { params: Promise<{ id: string }> };

/**
 * Ajoute/retire un template des favoris.
 * Body optionnel `{ favorited: boolean }` pour une opération IDEMPOTENTE
 * (recommandé) ; sans body, bascule l'état.
 */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  if (!(await getTemplate(id))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as {
    favorited?: boolean;
  } | null;
  const favorited =
    typeof body?.favorited === "boolean"
      ? await setFavorite(owner, id, body.favorited)
      : await toggleFavorite(owner, id);
  return Response.json({ favorited });
}
