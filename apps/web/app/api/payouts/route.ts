import { auth } from "@/auth";
import {
  getCreatorBalance,
  listCreatorPayouts,
  MIN_PAYOUT_USD,
  requestPayout,
} from "@/lib/payouts";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({
    balance: getCreatorBalance(owner),
    payouts: listCreatorPayouts(owner),
    minPayout: MIN_PAYOUT_USD,
  });
}

export async function POST() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const payout = requestPayout(owner);
    return Response.json({ payout });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Payout failed" },
      { status: 400 },
    );
  }
}
