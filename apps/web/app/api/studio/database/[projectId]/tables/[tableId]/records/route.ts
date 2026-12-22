import { auth } from "@/auth";
import {
  createRecord,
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
  try {
    return Response.json(
      await listRecords(owner, projectId, tableId, {
        search: url.searchParams.get("search") ?? undefined,
        page: Number(url.searchParams.get("page") ?? 1),
        limit: Number(url.searchParams.get("limit") ?? 10),
      }),
    );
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
