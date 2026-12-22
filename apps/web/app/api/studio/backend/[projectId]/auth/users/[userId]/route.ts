import { auth } from "@/auth";
import { deleteAppUser, setAppUserRoles } from "@/lib/studio-auth";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; userId: string }> };

/** Remplace les rôles d'un utilisateur applicatif. */
export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, userId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    roleIds?: string[];
  } | null;
  try {
    const user = await setAppUserRoles(
      owner,
      projectId,
      userId,
      body?.roleIds ?? [],
    );
    return Response.json({ user });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, userId } = await context.params;
  try {
    const deleted = await deleteAppUser(owner, projectId, userId);
    if (!deleted) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
