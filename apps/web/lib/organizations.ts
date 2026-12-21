import { getDatabase } from "./db";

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

export function createOrganization(owner: string, name: string): Organization {
  const database = getDatabase();
  const id = newId();
  const now = new Date().toISOString();
  database
    .prepare(
      "INSERT INTO organizations (id, name, owner, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(id, name, owner, now);
  database
    .prepare(
      "INSERT INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, 'owner', ?)",
    )
    .run(id, owner, now);
  return {
    id,
    name,
    owner,
    createdAt: now,
    role: "owner",
    memberCount: 1,
  };
}

export function listOrganizations(owner: string): Organization[] {
  const rows = getDatabase()
    .prepare(
      `SELECT o.*, m.role AS member_role,
        (SELECT COUNT(*) FROM organization_members m2 WHERE m2.org_id = o.id) AS member_count
       FROM organizations o
       JOIN organization_members m ON m.org_id = o.id
       WHERE m.member = ?
       ORDER BY o.created_at DESC`,
    )
    .all(owner) as Array<
    OrganizationRow & { member_role: string; member_count: number }
  >;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    owner: row.owner,
    createdAt: row.created_at,
    role: row.member_role,
    memberCount: Number(row.member_count),
  }));
}

export function getOrganization(id: string): OrganizationRow | undefined {
  return getDatabase()
    .prepare("SELECT * FROM organizations WHERE id = ?")
    .get(id) as OrganizationRow | undefined;
}

export function listMembers(orgId: string): OrganizationMember[] {
  const rows = getDatabase()
    .prepare(
      "SELECT * FROM organization_members WHERE org_id = ? ORDER BY created_at ASC",
    )
    .all(orgId) as MemberRow[];
  return rows.map((row) => ({
    member: row.member,
    role: row.role,
    createdAt: row.created_at,
  }));
}

export function memberRole(orgId: string, member: string): string | undefined {
  const row = getDatabase()
    .prepare(
      "SELECT role FROM organization_members WHERE org_id = ? AND member = ?",
    )
    .get(orgId, member) as { role: string } | undefined;
  return row?.role;
}

export function addMember(
  orgId: string,
  actor: string,
  email: string,
  role: "admin" | "member",
): void {
  if (memberRole(orgId, actor) !== "owner") {
    throw new Error("Only the organization owner can add members");
  }
  getDatabase()
    .prepare(
      "INSERT OR REPLACE INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, ?, ?)",
    )
    .run(orgId, email.toLowerCase(), role, new Date().toISOString());
}

export function removeMember(orgId: string, actor: string, email: string): void {
  const org = getOrganization(orgId);
  if (!org) throw new Error("Organization not found");
  if (memberRole(orgId, actor) !== "owner") {
    throw new Error("Only the organization owner can remove members");
  }
  if (email.toLowerCase() === org.owner.toLowerCase()) {
    throw new Error("The owner cannot be removed");
  }
  getDatabase()
    .prepare("DELETE FROM organization_members WHERE org_id = ? AND member = ?")
    .run(orgId, email.toLowerCase());
}
