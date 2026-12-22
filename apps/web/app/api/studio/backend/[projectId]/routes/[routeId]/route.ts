import { auth } from "@/auth";
import {
  deleteRoute,
  updateRoute,
  type BackendAccess,
} from "@/lib/studio-backend";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; routeId: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, routeId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    access?: BackendAccess;
    requiredRole?: string | null;
  } | null;
  try {
    const route = await updateRoute(owner, projectId, routeId, {
      access: body?.access,
      requiredRole: body?.requiredRole,
    });
    return Response.json({ route });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, routeId } = await context.params;
  try {
    const deleted = await deleteRoute(owner, projectId, routeId);
    if (!deleted) {
      return Response.json({ error: "Route not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
