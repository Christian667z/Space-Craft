import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin";
import { listTemplatesByStatus } from "@/lib/marketplace";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!isAdmin(owner)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  return Response.json({ templates: listTemplatesByStatus("pending") });
}
