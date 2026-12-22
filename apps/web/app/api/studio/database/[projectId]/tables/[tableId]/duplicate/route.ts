import { auth } from "@/auth";
import { duplicateTable, studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

/** Duplique une table (avec ou sans ses enregistrements). */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    includeRecords?: boolean;
  } | null;
  try {
    const table = await duplicateTable(
      owner,
      projectId,
      tableId,
      Boolean(body?.includeRecords),
    );
    return Response.json({ table }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
