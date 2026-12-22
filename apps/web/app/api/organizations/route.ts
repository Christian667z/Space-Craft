import { auth } from "@/auth";
import { createOrganization, listOrganizations } from "@/lib/organizations";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({ organizations: await listOrganizations(owner) });
}

export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    name?: string;
  } | null;
  const name = (body?.name ?? "").trim();
  if (name.length < 2 || name.length > 60) {
    return Response.json(
      { error: "Name must be 2-60 characters" },
      { status: 400 },
    );
  }
  return Response.json(
    { organization: await createOrganization(owner, name) },
    { status: 201 },
  );
}
