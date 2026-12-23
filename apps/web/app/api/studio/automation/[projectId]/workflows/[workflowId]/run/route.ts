import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { runWorkflowManually } from "@/lib/studio-automation";

type Context = { params: Promise<{ projectId: string; workflowId: string }> };

/** Exécution manuelle avec un payload optionnel (contexte des conditions/templates). */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, workflowId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    payload?: Record<string, unknown>;
  } | null;
  try {
    const run = await runWorkflowManually(
      owner,
      projectId,
      workflowId,
      body?.payload ?? {},
    );
    return Response.json({ run });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
