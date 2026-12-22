import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { buildOpenApi } from "@/lib/studio-docs";

type Context = { params: Promise<{ projectId: string }> };

/** Export OpenAPI 3.1 des endpoints du projet. */
export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    const document = await buildOpenApi(owner, projectId);
    return Response.json(document, {
      headers: {
        "content-disposition": `inline; filename="spacecraft-${projectId}-openapi.json"`,
      },
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
