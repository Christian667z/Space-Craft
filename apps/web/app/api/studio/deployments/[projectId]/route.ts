import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { listDeployments, publishDeployment } from "@/lib/deployments";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({
      deployments: await listDeployments(owner, projectId),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

/** Publie la version courante : snapshot immuable + version suivante. */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    const deployment = await publishDeployment(owner, projectId);
    return Response.json({ deployment }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
