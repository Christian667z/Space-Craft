import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  createWorkflow,
  listWorkflows,
  type WorkflowAction,
  type WorkflowCondition,
  type WorkflowTrigger,
} from "@/lib/studio-automation";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ workflows: await listWorkflows(owner, projectId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    trigger?: WorkflowTrigger;
    conditions?: WorkflowCondition[];
    actions?: WorkflowAction[];
  } | null;
  try {
    const workflow = await createWorkflow(owner, projectId, {
      name: body?.name ?? "",
      trigger: body?.trigger,
      conditions: body?.conditions,
      actions: body?.actions,
    });
    return Response.json({ workflow }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
