import { auth } from "@/auth";
import {
  previewTableUpdate,
  studioErrorResponse,
  type TableColumn,
} from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

/** Prévisualise un changement de schéma : { name?, columns? } → diff + alertes. */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    columns?: TableColumn[];
  } | null;
  try {
    const preview = await previewTableUpdate(owner, projectId, tableId, {
      name: body?.name,
      columns: body?.columns,
    });
    return Response.json({ preview });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
