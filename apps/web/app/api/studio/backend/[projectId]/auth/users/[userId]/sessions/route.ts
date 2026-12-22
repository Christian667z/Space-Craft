import { auth } from "@/auth";
import { revokeAppUserSessions } from "@/lib/studio-auth";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; userId: string }> };

/** Révoque toutes les sessions d'un utilisateur applicatif. */
export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, userId } = await context.params;
  try {
    const revoked = await revokeAppUserSessions(owner, projectId, userId);
    return Response.json({ revoked });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
