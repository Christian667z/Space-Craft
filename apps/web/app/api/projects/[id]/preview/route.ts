import { auth } from "@/auth";
import { regenerateProjectPreview } from "@/lib/preview";
import { ProjectPermissionError } from "@/lib/projects";

type Context = { params: Promise<{ id: string }> };

/** Régénère manuellement la miniature d'un projet. */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  try {
    const generated = await regenerateProjectPreview(owner, id);
    if (!generated) {
      return Response.json(
        { error: "Preview could not be generated for this project" },
        { status: 422 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof ProjectPermissionError) {
      return Response.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}
