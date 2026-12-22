import { auth } from "@/auth";
import {
  createTable,
  listTables,
  studioErrorResponse,
  type TableColumn,
} from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ tables: await listTables(owner, projectId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    columns?: TableColumn[];
  } | null;
  try {
    const table = await createTable(owner, projectId, {
      name: body?.name ?? "",
      columns: body?.columns ?? [],
    });
    return Response.json({ table }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
