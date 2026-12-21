import { getDatabase } from "./db";

export type Profile = {
  owner: string;
  displayName: string;
  bio: string;
  updatedAt: string;
};

type ProfileRow = {
  owner: string;
  display_name: string;
  bio: string;
  updated_at: string;
};

export function getProfile(owner: string): Profile | undefined {
  const row = getDatabase()
    .prepare("SELECT * FROM profiles WHERE owner = ?")
    .get(owner) as ProfileRow | undefined;
  if (!row) return undefined;
  return {
    owner: row.owner,
    displayName: row.display_name,
    bio: row.bio,
    updatedAt: row.updated_at,
  };
}

export function upsertProfile(
  owner: string,
  input: { displayName: string; bio: string },
): Profile {
  const now = new Date().toISOString();
  getDatabase()
    .prepare(
      `INSERT INTO profiles (owner, display_name, bio, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(owner) DO UPDATE SET
         display_name = excluded.display_name,
         bio = excluded.bio,
         updated_at = excluded.updated_at`,
    )
    .run(owner, input.displayName, input.bio, now);
  return { owner, displayName: input.displayName, bio: input.bio, updatedAt: now };
}
