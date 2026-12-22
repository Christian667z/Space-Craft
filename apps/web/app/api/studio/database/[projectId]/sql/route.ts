import { auth } from "@/auth";
import { runSql, studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

/** Console SQL en lecture seule, exécutée sur une copie en mémoire du projet. */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    sql?: string;
  } | null;
  try {
    return Response.json(await runSql(owner, projectId, body?.sql ?? ""));
  } catch (error) {
    return studioErrorResponse(error);
  }
}
