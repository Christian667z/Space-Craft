import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  createFunction,
  listFunctions,
  type BackendFunction,
} from "@/lib/studio-functions";
import type { BackendAccess, BackendMethod } from "@/lib/studio-backend";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ functions: await listFunctions(owner, projectId) });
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
    method?: BackendMethod;
    path?: string;
    code?: string;
    timeoutMs?: number;
    access?: BackendAccess;
    requiredRole?: string | null;
  } | null;
  try {
    const fn: BackendFunction = await createFunction(owner, projectId, {
      name: body?.name ?? "",
      method: body?.method ?? "POST",
      path: body?.path ?? "",
      code: body?.code,
      timeoutMs: body?.timeoutMs,
      access: body?.access,
      requiredRole: body?.requiredRole,
    });
    return Response.json({ fn }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
