import { getDb } from "./db";

export type Organization = {
  id: string;
  name: string;
  owner: string;
  createdAt: string;
  role: string;
  memberCount: number;
};

export type OrganizationMember = {
  member: string;
  role: string;
  createdAt: string;
};

type OrganizationRow = {
  id: string;
  name: string;
  owner: string;
  created_at: string;
};

type MemberRow = {
  org_id: string;
  member: string;
  role: string;
  created_at: string;
};

function newId(): string {
  return `org_${Math.random().toString(36).slice(2, 10)}`;
}

export async function createOrganization(
  owner: string,
  name: string,
): Promise<Organization> {
  const db = await getDb();
  const id = newId();
  const now = new Date().toISOString();
  await db.transaction(async (tx) => {
    await tx.run(
      "INSERT INTO organizations (id, name, owner, created_at) VALUES (?, ?, ?, ?)",
      [id, name, owner, now],
    );
    await tx.run(
      "INSERT INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, 'owner', ?)",
      [id, owner, now],
    );
  });
  return {
    id,
    name,
    owner,
    createdAt: now,
    role: "owner",
    memberCount: 1,
  };
}

export async function listOrganizations(
  owner: string,
): Promise<Organization[]> {
  const db = await getDb();
  const rows = await db.all<
    OrganizationRow & { member_role: string; member_count: number }
  >(
    `SELECT o.*, m.role AS member_role,
      (SELECT COUNT(*) FROM organization_members m2 WHERE m2.org_id = o.id) AS member_count
     FROM organizations o
     JOIN organization_members m ON m.org_id = o.id
     WHERE m.member = ?
     ORDER BY o.created_at DESC`,
    [owner],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    owner: row.owner,
    createdAt: row.created_at,
    role: row.member_role,
    memberCount: Number(row.member_count),
  }));
}

export async function getOrganization(
  id: string,
): Promise<OrganizationRow | undefined> {
  const db = await getDb();
  return db.get<OrganizationRow>("SELECT * FROM organizations WHERE id = ?", [
    id,
  ]);
}

export async function listMembers(
  orgId: string,
): Promise<OrganizationMember[]> {
  const db = await getDb();
  const rows = await db.all<MemberRow>(
    "SELECT * FROM organization_members WHERE org_id = ? ORDER BY created_at ASC",
    [orgId],
  );
  return rows.map((row) => ({
    member: row.member,
    role: row.role,
    createdAt: row.created_at,
  }));
}

export async function memberRole(
  orgId: string,
  member: string,
): Promise<string | undefined> {
  const db = await getDb();
  const row = await db.get<{ role: string }>(
    "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
    [orgId, member],
  );
  return row?.role;
}

export async function addMember(
  orgId: string,
  actor: string,
  email: string,
  role: "admin" | "member",
): Promise<void> {
  if ((await memberRole(orgId, actor)) !== "owner") {
    throw new Error("Only the organization owner can add members");
  }
  const db = await getDb();
  await db.run(
    `INSERT INTO organization_members (org_id, member, role, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(org_id, member) DO UPDATE SET role = excluded.role`,
    [orgId, email.toLowerCase(), role, new Date().toISOString()],
  );
}

export async function removeMember(
  orgId: string,
  actor: string,
  email: string,
): Promise<void> {
  const org = await getOrganization(orgId);
  if (!org) throw new Error("Organization not found");
  if ((await memberRole(orgId, actor)) !== "owner") {
    throw new Error("Only the organization owner can remove members");
  }
  if (email.toLowerCase() === org.owner.toLowerCase()) {
    throw new Error("The owner cannot be removed");
  }
  const db = await getDb();
  await db.run(
    "DELETE FROM organization_members WHERE org_id = ? AND member = ?",
    [orgId, email.toLowerCase()],
  );
}
