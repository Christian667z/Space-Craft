import { auth } from "@/auth";
import { checkIntegrity, studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

/** Audit d'intégrité : références cassées, doublons, champs requis manquants. */
export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json(await checkIntegrity(owner, projectId));
  } catch (error) {
    return studioErrorResponse(error);
  }
}
