import { auth } from "@/auth";
import { completeTransaction } from "@/lib/billing";

/** Complète un paiement simulé - uniquement en dev (PAYMENT_SIMULATION=1). */
export async function POST(request: Request) {
  if (process.env.PAYMENT_SIMULATION !== "1") {
    return Response.json({ error: "Simulation disabled" }, { status: 403 });
  }
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    transactionId?: string;
  } | null;
  if (!body?.transactionId) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  const completed = await completeTransaction(
    owner,
    body.transactionId,
    "simulated",
  );
  if (!completed) {
    return Response.json({ error: "Transaction not found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
