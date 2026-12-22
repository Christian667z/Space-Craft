import { auth } from "@/auth";
import { importRecords, studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

/** Import CSV/JSON : { format, content } → { imported, errors } */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    format?: string;
    content?: string;
    mapping?: Record<string, string | null> | null;
    mode?: string;
  } | null;
  if (!body?.content) {
    return Response.json({ error: "content is required" }, { status: 400 });
  }
  try {
    const result = await importRecords(
      owner,
      projectId,
      tableId,
      body.format === "json" ? "json" : "csv",
      body.content,
      {
        mapping: body.mapping ?? undefined,
        mode: body.mode === "atomic" ? "atomic" : "partial",
      },
    );
    return Response.json(result);
  } catch (error) {
    return studioErrorResponse(error);
  }
}
