import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  deleteMiddleware,
  updateMiddleware,
} from "@/lib/studio-middleware";

type Context = {
  params: Promise<{ projectId: string; middlewareId: string }>;
};

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, middlewareId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    enabled?: boolean;
    config?: Record<string, unknown>;
    position?: number;
  } | null;
  try {
    const middleware = await updateMiddleware(
      owner,
      projectId,
      middlewareId,
      body ?? {},
    );
    return Response.json({ middleware });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, middlewareId } = await context.params;
  try {
    const deleted = await deleteMiddleware(owner, projectId, middlewareId);
    if (!deleted) {
      return Response.json({ error: "Middleware not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
