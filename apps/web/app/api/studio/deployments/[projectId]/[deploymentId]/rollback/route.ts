import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { rollbackDeployment } from "@/lib/deployments";

type Context = {
  params: Promise<{ projectId: string; deploymentId: string }>;
};

/** Réactive une version antérieure. */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, deploymentId } = await context.params;
  try {
    return Response.json({
      deployment: await rollbackDeployment(owner, projectId, deploymentId),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
