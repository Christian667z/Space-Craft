import { auth } from "@/auth";
import { getEffectivePlanId } from "@/lib/billing";
import { addMember, getOrganization, listMembers, removeMember } from "@/lib/organizations";
import { limitsFor } from "@/lib/plans";

type Context = { params: Promise<{ id: string }> };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const organization = await getOrganization(id);
  if (!organization) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    role?: "admin" | "member";
  } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  const role = body?.role === "admin" ? "admin" : "member";
  if (!emailPattern.test(email)) {
    return Response.json({ error: "Invalid email" }, { status: 400 });
  }

  // Sièges limités par le plan du propriétaire de l'organisation.
  const seats = limitsFor(await getEffectivePlanId(organization.owner)).teamSeats;
  const members = await listMembers(id);
  const alreadyMember = members.some((member) => member.member === email);
  if (!alreadyMember && members.length >= seats) {
    return Response.json(
      {
        error: "seat_limit",
        message: `This workspace plan allows ${seats} seat(s). Upgrade to Agency to invite more members.`,
      },
      { status: 403 },
    );
  }
  try {
    await addMember(id, owner, email, role);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed" },
      { status: 403 },
    );
  }
}

export async function DELETE(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    email?: string;
  } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  if (!email) {
    return Response.json({ error: "Invalid email" }, { status: 400 });
  }
  try {
    await removeMember(id, owner, email);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed" },
      { status: 403 },
    );
  }
}
