import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  createRoute,
  listRoutes,
  type BackendAccess,
  type BackendMethod,
  type BackendOperation,
} from "@/lib/studio-backend";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ routes: await listRoutes(owner, projectId) });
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
    method?: BackendMethod;
    path?: string;
    tableId?: string;
    operation?: BackendOperation;
    access?: BackendAccess;
    requiredRole?: string | null;
  } | null;
  try {
    const route = await createRoute(owner, projectId, {
      method: body?.method ?? "GET",
      path: body?.path ?? "",
      tableId: body?.tableId ?? "",
      operation: body?.operation ?? "list",
      access: body?.access,
      requiredRole: body?.requiredRole,
    });
    return Response.json({ route }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
