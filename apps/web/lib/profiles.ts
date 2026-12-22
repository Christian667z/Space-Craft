import { getDb } from "./db";

export type ProfilePreferences = {
  language?: string;
  theme?: string;
  emailNotifications?: boolean;
};

export type Profile = {
  owner: string;
  displayName: string;
  bio: string;
  avatarUrl?: string;
  bannerUrl?: string;
  handle?: string;
  preferences: ProfilePreferences;
  updatedAt: string;
};

type ProfileRow = {
  owner: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  banner_url: string | null;
  handle: string | null;
  preferences: string | null;
  updated_at: string;
};

function rowToProfile(row: ProfileRow): Profile {
  let preferences: ProfilePreferences = {};
  try {
    preferences = row.preferences
      ? (JSON.parse(row.preferences) as ProfilePreferences)
      : {};
  } catch {
    preferences = {};
  }
  return {
    owner: row.owner,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url ?? undefined,
    bannerUrl: row.banner_url ?? undefined,
    handle: row.handle ?? undefined,
    preferences,
    updatedAt: row.updated_at,
  };
}

export async function getProfile(owner: string): Promise<Profile | undefined> {
  const db = await getDb();
  const row = await db.get<ProfileRow>(
    "SELECT * FROM profiles WHERE owner = ?",
    [owner],
  );
  return row ? rowToProfile(row) : undefined;
}

export async function getProfileByHandle(
  handle: string,
): Promise<Profile | undefined> {
  const db = await getDb();
  const row = await db.get<ProfileRow>(
    "SELECT * FROM profiles WHERE lower(handle) = lower(?)",
    [handle],
  );
  return row ? rowToProfile(row) : undefined;
}

export async function upsertProfile(
  owner: string,
  input: {
    displayName: string;
    bio: string;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    handle?: string | null;
    preferences?: ProfilePreferences;
  },
): Promise<Profile> {
  const now = new Date().toISOString();
  const db = await getDb();
  const existing = await getProfile(owner);
  const preferences = {
    ...existing?.preferences,
    ...input.preferences,
  };
  await db.run(
    `INSERT INTO profiles (owner, display_name, bio, avatar_url, banner_url, handle, preferences, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner) DO UPDATE SET
       display_name = excluded.display_name,
       bio = excluded.bio,
       avatar_url = CASE WHEN excluded.avatar_url = '' THEN NULL ELSE COALESCE(excluded.avatar_url, profiles.avatar_url) END,
       banner_url = CASE WHEN excluded.banner_url = '' THEN NULL ELSE COALESCE(excluded.banner_url, profiles.banner_url) END,
       handle = COALESCE(excluded.handle, profiles.handle),
       preferences = excluded.preferences,
       updated_at = excluded.updated_at`,
    [
      owner,
      input.displayName,
      input.bio,
      input.avatarUrl ?? null,
      input.bannerUrl ?? null,
      input.handle ?? null,
      JSON.stringify(preferences),
      now,
    ],
  );
  const stored = await getProfile(owner);
  if (!stored) throw new Error("Profile not found after upsert");
  return stored;
}
