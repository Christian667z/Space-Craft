import { auth } from "@/auth";
import { previewImport, studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

/** Aperçu d'import : { format, content } → en-têtes, mapping suggéré, lignes. */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    format?: string;
    content?: string;
  } | null;
  if (!body?.content) {
    return Response.json({ error: "content is required" }, { status: 400 });
  }
  try {
    const preview = await previewImport(
      owner,
      projectId,
      tableId,
      body.format === "json" ? "json" : "csv",
      body.content,
    );
    return Response.json(preview);
  } catch (error) {
    return studioErrorResponse(error);
  }
}
