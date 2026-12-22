import { auth } from "@/auth";
import { createAppRole, listAppRoles } from "@/lib/studio-auth";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ roles: await listAppRoles(owner, projectId) });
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
  } | null;
  try {
    return Response.json(
      { role: await createAppRole(owner, projectId, body?.name ?? "") },
      { status: 201 },
    );
  } catch (error) {
    return studioErrorResponse(error);
  }
}
