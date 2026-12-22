import { auth } from "@/auth";
import { exportRecords, studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string; tableId: string }> };

/** Export des enregistrements : ?format=csv (défaut) ou ?format=json */
export async function GET(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId, tableId } = await context.params;
  const format =
    new URL(request.url).searchParams.get("format") === "json" ? "json" : "csv";
  try {
    const result = await exportRecords(owner, projectId, tableId, format);
    return new Response(result.content, {
      headers: {
        "content-type": `${result.mimeType}; charset=utf-8`,
        "content-disposition": `attachment; filename="${result.filename}"`,
      },
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
