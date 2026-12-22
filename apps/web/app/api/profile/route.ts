import { auth } from "@/auth";
import {
  getProfile,
  getProfileByHandle,
  upsertProfile,
  type ProfilePreferences,
} from "@/lib/profiles";

const MAX_IMAGE_LENGTH = 400_000; // ~300 Ko en data URL
const HANDLE_PATTERN = /^[a-z0-9_-]{3,30}$/;

function validImage(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_IMAGE_LENGTH &&
    (value.startsWith("data:image/") || value.startsWith("https://"))
  );
}

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return Response.json({ profile: (await getProfile(owner)) ?? null });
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
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    handle?: string | null;
    preferences?: ProfilePreferences;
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
  // "" = supprimer l'image ; absent = ne pas toucher.
  if (body?.avatarUrl != null && body.avatarUrl !== "" && !validImage(body.avatarUrl)) {
    return Response.json(
      { error: "Avatar must be an image under 300 KB (data URL or https)" },
      { status: 400 },
    );
  }
  if (body?.bannerUrl != null && body.bannerUrl !== "" && !validImage(body.bannerUrl)) {
    return Response.json(
      { error: "Banner must be an image under 300 KB (data URL or https)" },
      { status: 400 },
    );
  }
  let handle: string | null | undefined;
  if (body?.handle !== undefined) {
    const raw = (body.handle ?? "").trim().toLowerCase();
    if (raw && !HANDLE_PATTERN.test(raw)) {
      return Response.json(
        { error: "Handle must be 3-30 characters: a-z, 0-9, - or _" },
        { status: 400 },
      );
    }
    handle = raw || null;
    if (handle) {
      const existing = await getProfileByHandle(handle);
      if (existing && existing.owner !== owner) {
        return Response.json(
          { error: "This handle is already taken" },
          { status: 400 },
        );
      }
    }
  }

  const preferences: ProfilePreferences = {};
  if (typeof body?.preferences?.language === "string") {
    preferences.language = body.preferences.language;
  }
  if (typeof body?.preferences?.theme === "string") {
    preferences.theme = body.preferences.theme;
  }
  if (typeof body?.preferences?.emailNotifications === "boolean") {
    preferences.emailNotifications = body.preferences.emailNotifications;
  }

  try {
    return Response.json({
      profile: await upsertProfile(owner, {
        displayName,
        bio,
        avatarUrl: body?.avatarUrl,
        bannerUrl: body?.bannerUrl,
        handle,
        preferences,
      }),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save profile";
    return Response.json(
      {
        error: message.includes("UNIQUE")
          ? "This handle is already taken"
          : message,
      },
      { status: 400 },
    );
  }
}
