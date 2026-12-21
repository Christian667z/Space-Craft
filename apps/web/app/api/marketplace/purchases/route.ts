import { auth } from "@/auth";
import { listPurchases } from "@/lib/marketplace";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({ purchases: listPurchases(owner) });
}
