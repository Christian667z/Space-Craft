import { auth } from "@/auth";
import { getTemplate, purchaseTemplate } from "@/lib/marketplace";
import { isEmailVerified } from "@/lib/users";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await isEmailVerified(owner))) {
    return Response.json(
      {
        error: "email_not_verified",
        message: "Confirm your email address before purchasing.",
      },
      { status: 403 },
    );
  }
  const { id } = await context.params;
  const template = await getTemplate(id);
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
  const purchase = await purchaseTemplate(owner, id);
  return Response.json({ purchase });
}
