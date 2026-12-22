import { auth } from "@/auth";
import { listEnvVars, saveEnvVar, type EnvEnvironment } from "@/lib/env-vars";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ envVars: await listEnvVars(owner, projectId) });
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
    key?: string;
    value?: string;
    environment?: EnvEnvironment;
  } | null;
  try {
    const envVar = await saveEnvVar(owner, projectId, {
      key: body?.key ?? "",
      value: body?.value ?? "",
      environment: body?.environment ?? "development",
    });
    return Response.json({ envVar });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
