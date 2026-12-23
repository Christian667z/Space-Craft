import { auth } from "@/auth";
import {
  createRecord,
  deleteRecords,
  listRecords,
  studioErrorResponse,
} from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

export async function GET(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const url = new URL(request.url);
  const direction = url.searchParams.get("direction");
  try {
    return Response.json(
      await listRecords(owner, projectId, tableId, {
        search: url.searchParams.get("search") ?? undefined,
        page: Number(url.searchParams.get("page") ?? 1),
        limit: Number(url.searchParams.get("limit") ?? 10),
        sort: url.searchParams.get("sort") ?? undefined,
        direction: direction === "asc" ? "asc" : "desc",
      }),
    );
  } catch (error) {
    return studioErrorResponse(error);
  }
}

/** Suppression groupée : { ids: string[] } → { deleted, errors }. */
export async function DELETE(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    ids?: unknown;
  } | null;
  const ids = Array.isArray(body?.ids)
    ? body.ids.filter((id): id is string => typeof id === "string")
    : [];
  if (!ids.length) {
    return Response.json({ error: "ids is required" }, { status: 400 });
  }
  try {
    return Response.json(await deleteRecords(owner, projectId, tableId, ids));
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    data?: Record<string, unknown>;
  } | null;
  try {
    const record = await createRecord(
      owner,
      projectId,
      tableId,
      body?.data ?? {},
    );
    return Response.json({ record }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
