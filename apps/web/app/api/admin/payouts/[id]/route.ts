import { auth } from "@/auth";
import { canManageFinance, logAdminAction } from "@/lib/admin";
import { setPayoutStatus } from "@/lib/payouts";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!(await canManageFinance(owner))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    action?: "paid" | "reject";
  } | null;
  if (body?.action !== "paid" && body?.action !== "reject") {
    return Response.json({ error: "Invalid action" }, { status: 400 });
  }
  const status = body.action === "paid" ? "paid" : "rejected";
  const updated = await setPayoutStatus(id, status);
  if (!updated) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  await logAdminAction(owner as string, `payout.${status}`, id);
  return Response.json({ ok: true, status });
}
