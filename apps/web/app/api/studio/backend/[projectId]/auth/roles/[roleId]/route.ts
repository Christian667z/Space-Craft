import { auth } from "@/auth";
import { deleteAppRole } from "@/lib/studio-auth";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; roleId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, roleId } = await context.params;
  try {
    const deleted = await deleteAppRole(owner, projectId, roleId);
    if (!deleted) {
      return Response.json({ error: "Role not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
