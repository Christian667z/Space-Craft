import { auth } from "@/auth";
import {
  deleteTable,
  getTable,
  studioErrorResponse,
  updateTable,
  type TableColumn,
} from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  try {
    return Response.json({ table: await getTable(owner, projectId, tableId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    columns?: TableColumn[];
  } | null;
  try {
    return Response.json({
      table: await updateTable(owner, projectId, tableId, body ?? {}),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  try {
    await deleteTable(owner, projectId, tableId);
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
