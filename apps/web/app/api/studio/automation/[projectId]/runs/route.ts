import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { listRuns } from "@/lib/studio-automation";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  const workflowId = new URL(request.url).searchParams.get("workflowId") ?? undefined;
  try {
    return Response.json({
      runs: await listRuns(owner, projectId, workflowId, 30),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
