import { auth } from "@/auth";
import { rollbackMigration, studioErrorResponse } from "@/lib/studio-database";

type Context = {
  params: Promise<{ projectId: string; migrationId: string }>;
};

/** Annule la dernière migration de schéma (rollback). */
export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, migrationId } = await context.params;
  try {
    return Response.json({
      table: await rollbackMigration(owner, projectId, migrationId),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
