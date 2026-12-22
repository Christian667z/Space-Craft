import { auth } from "@/auth";
import { deleteEnvVar } from "@/lib/env-vars";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; envId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, envId } = await context.params;
  try {
    const deleted = await deleteEnvVar(owner, projectId, envId);
    if (!deleted) {
      return Response.json({ error: "Variable not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
