import { auth } from "@/auth";
import { getTemplate, purchaseTemplate } from "@/lib/marketplace";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const template = getTemplate(id);
  if (!template || template.status !== "approved") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  if (template.price > 0 && process.env.PAYMENT_SIMULATION !== "1") {
    return Response.json(
      {
        error: "payment_not_available",
        message: "Paid checkout is coming soon. Free templates can be claimed now.",
      },
      { status: 402 },
    );
  }
  const purchase = purchaseTemplate(owner, id);
  return Response.json({ purchase });
}
