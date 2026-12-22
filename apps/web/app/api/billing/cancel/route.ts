import { auth } from "@/auth";
import { cancelSubscription } from "@/lib/billing";

export async function POST() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({ canceled: await cancelSubscription(owner) });
}
