import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  deleteFunction,
  getFunction,
  updateFunction,
} from "@/lib/studio-functions";
import type { BackendAccess, BackendMethod } from "@/lib/studio-backend";

type Context = { params: Promise<{ projectId: string; functionId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, functionId } = await context.params;
  try {
    return Response.json({ fn: await getFunction(owner, projectId, functionId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, functionId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    method?: BackendMethod;
    path?: string;
    code?: string;
    timeoutMs?: number;
    access?: BackendAccess;
    requiredRole?: string | null;
  } | null;
  try {
    const fn = await updateFunction(owner, projectId, functionId, body ?? {});
    return Response.json({ fn });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, functionId } = await context.params;
  try {
    const deleted = await deleteFunction(owner, projectId, functionId);
    if (!deleted) {
      return Response.json({ error: "Function not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
