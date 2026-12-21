import { auth } from "@/auth";
import { getProfile, upsertProfile } from "@/lib/profiles";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({ profile: getProfile(owner) ?? null });
}

export async function PUT(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    displayName?: string;
    bio?: string;
  } | null;
  const displayName = (body?.displayName ?? "").trim();
  const bio = (body?.bio ?? "").trim();
  if (!displayName || displayName.length > 60) {
    return Response.json(
      { error: "Display name is required (max 60 characters)" },
      { status: 400 },
    );
  }
  if (bio.length > 300) {
    return Response.json(
      { error: "Bio is too long (max 300 characters)" },
      { status: 400 },
    );
  }
  return Response.json({ profile: upsertProfile(owner, { displayName, bio }) });
}
