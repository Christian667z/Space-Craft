import { auth } from "@/auth";
import { listLogs } from "@/lib/studio-backend";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ logs: await listLogs(owner, projectId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
