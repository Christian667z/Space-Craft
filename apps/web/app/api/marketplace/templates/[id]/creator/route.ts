import { auth } from "@/auth";
import {
  deleteCreatorTemplate,
  duplicateCreatorTemplate,
} from "@/lib/marketplace";

type Context = { params: Promise<{ id: string }> };

/** Supprime un brouillon / template refusé du créateur connecté. */
export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const deleted = await deleteCreatorTemplate(owner, id);
  if (!deleted) {
    return Response.json(
      { error: "Not found, or only drafts and rejected templates can be deleted" },
      { status: 403 },
    );
  }
  return Response.json({ deleted: true });
}

/** Duplique un template en brouillon privé. */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const copy = await duplicateCreatorTemplate(owner, id);
  if (!copy) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({ template: copy }, { status: 201 });
}
