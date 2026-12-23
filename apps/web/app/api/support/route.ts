import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import {
  createTicket,
  isSupportStaff,
  listAllTickets,
  listMyTickets,
} from "@/lib/support";

/** GET /api/support - mes tickets (?scope=all pour le staff). */
export async function GET(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const scope = new URL(request.url).searchParams.get("scope");
  try {
    if (scope === "all") {
      if (!(await isSupportStaff(owner))) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      return Response.json({ tickets: await listAllTickets(owner) });
    }
    return Response.json({ tickets: await listMyTickets(owner) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

/** POST /api/support - crée un ticket { subject, message, priority? }. */
export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as {
    subject?: string;
    message?: string;
    priority?: "low" | "normal" | "high";
  } | null;
  try {
    const ticket = await createTicket(owner, {
      subject: body?.subject ?? "",
      message: body?.message ?? "",
      priority: body?.priority,
    });
    return Response.json({ ticket }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
