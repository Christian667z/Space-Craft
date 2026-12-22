import { auth } from "@/auth";
import {
  deleteRecord,
  studioErrorResponse,
  updateRecord,
} from "@/lib/studio-database";

type Context = {
  params: Promise<{ projectId: string; tableId: string; recordId: string }>;
};

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId, recordId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    data?: Record<string, unknown>;
  } | null;
  try {
    const record = await updateRecord(
      owner,
      projectId,
      tableId,
      recordId,
      body?.data ?? {},
    );
    return Response.json({ record });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId, recordId } = await context.params;
  try {
    const deleted = await deleteRecord(owner, projectId, tableId, recordId);
    if (!deleted) {
      return Response.json({ error: "Record not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
