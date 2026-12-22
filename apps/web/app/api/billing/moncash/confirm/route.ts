import { auth } from "@/auth";
import { completeTransaction, listTransactions } from "@/lib/billing";
import { retrieveMonCashPayment } from "@/lib/moncash";

/** Vérifie auprès de MonCash qu'un paiement en attente a bien été réglé. */
export async function POST(request: Request) {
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
  const transaction = (await listTransactions(owner)).find(
    (candidate) => candidate.id === body.transactionId,
  );
  if (!transaction) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  if (transaction.status === "completed") {
    return Response.json({ ok: true, status: "completed" });
  }
  if (transaction.provider !== "moncash") {
    return Response.json({ error: "Not a MonCash transaction" }, { status: 400 });
  }
  try {
    const result = await retrieveMonCashPayment(transaction.id);
    if (!result.paid) {
      return Response.json({
        ok: false,
        status: "pending",
        message: "Payment not confirmed yet. Try again in a minute.",
      });
    }
    await completeTransaction(owner, transaction.id, result.reference);
    return Response.json({ ok: true, status: "completed" });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Verification failed",
      },
      { status: 400 },
    );
  }
}
