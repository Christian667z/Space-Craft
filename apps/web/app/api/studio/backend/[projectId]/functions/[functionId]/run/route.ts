import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { testFunction } from "@/lib/studio-functions";

type Context = { params: Promise<{ projectId: string; functionId: string }> };

/** Exécute la fonction dans la sandbox avec une entrée de test. */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, functionId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    body?: unknown;
    query?: Record<string, string>;
  } | null;
  try {
    return Response.json(
      await testFunction(owner, projectId, functionId, {
        body: body?.body,
        query: body?.query,
      }),
    );
  } catch (error) {
    return studioErrorResponse(error);
  }
}
