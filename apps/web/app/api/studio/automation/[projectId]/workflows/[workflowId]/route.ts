import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  deleteWorkflow,
  updateWorkflow,
  type WorkflowAction,
  type WorkflowCondition,
  type WorkflowTrigger,
} from "@/lib/studio-automation";

type Context = { params: Promise<{ projectId: string; workflowId: string }> };

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, workflowId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    enabled?: boolean;
    trigger?: WorkflowTrigger;
    conditions?: WorkflowCondition[];
    actions?: WorkflowAction[];
  } | null;
  try {
    const workflow = await updateWorkflow(owner, projectId, workflowId, body ?? {});
    return Response.json({ workflow });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, workflowId } = await context.params;
  try {
    const deleted = await deleteWorkflow(owner, projectId, workflowId);
    if (!deleted) {
      return Response.json({ error: "Workflow not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
