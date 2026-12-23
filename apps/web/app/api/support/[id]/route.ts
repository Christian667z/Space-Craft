import { auth } from "@/auth";
import { studioErrorResponse } from "@/lib/studio-database";
import { getTicket, replyToTicket, setTicketStatus } from "@/lib/support";

type Context = { params: Promise<{ id: string }> };

/** GET /api/support/[id] - ticket visible par son propriétaire ou le staff. */
export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  try {
    return Response.json({ ticket: await getTicket(owner, id) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

/** POST /api/support/[id] - répond { body }. */
export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    body?: string;
  } | null;
  try {
    return Response.json({
      ticket: await replyToTicket(owner, id, body?.body ?? ""),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

/** PATCH /api/support/[id] - ferme/rouvre { status }. */
export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    status?: string;
  } | null;
  try {
    return Response.json({
      ticket: await setTicketStatus(
        owner,
        id,
        body?.status === "closed" ? "closed" : "open",
      ),
    });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
