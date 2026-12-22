import { auth } from "@/auth";
import { canModerate, logAdminAction } from "@/lib/admin";
import { setTemplateStatus } from "@/lib/marketplace";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!(await canModerate(owner))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: "approve" | "reject";
    note?: string;
  } | null;
  if (body?.action !== "approve" && body?.action !== "reject") {
    return Response.json({ error: "Invalid action" }, { status: 400 });
  }
  const status = body.action === "approve" ? "approved" : "rejected";
  const note =
    body.action === "reject" ? (body.note ?? "").trim().slice(0, 300) : undefined;
  const updated = await setTemplateStatus(id, status, note || undefined);
  if (!updated) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  await logAdminAction(owner as string, `template.${status}`, id);
  return Response.json({ ok: true, status });
}
