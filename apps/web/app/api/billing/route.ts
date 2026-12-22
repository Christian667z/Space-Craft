import { auth } from "@/auth";
import { getActiveSubscription, listTransactions } from "@/lib/billing";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({
    subscription: (await getActiveSubscription(owner)) ?? null,
    transactions: await listTransactions(owner),
  });
}
