import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { unpublishProject } from "@/lib/deployments";

type Context = { params: Promise<{ projectId: string }> };

/** Dépublie l'application (toutes les versions actives). */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ unpublished: await unpublishProject(owner, projectId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
