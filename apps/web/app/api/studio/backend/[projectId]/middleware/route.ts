import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  createMiddleware,
  listMiddleware,
  type MiddlewareType,
} from "@/lib/studio-middleware";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ middleware: await listMiddleware(owner, projectId) });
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
    type?: MiddlewareType;
    config?: Record<string, unknown>;
  } | null;
  try {
    const middleware = await createMiddleware(owner, projectId, {
      name: body?.name ?? "",
      type: body?.type ?? "header",
      config: body?.config ?? {},
    });
    return Response.json({ middleware }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
