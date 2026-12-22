import { auth } from "@/auth";
import { getAdminRole, logAdminAction, setAdminRole, type AdminRole } from "@/lib/admin";

const ROLES: Array<AdminRole | "none"> = [
  "super_admin",
  "moderator",
  "support",
  "none",
];

export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if ((await getAdminRole(owner)) !== "super_admin") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    role?: AdminRole | "none";
  } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  const role = body?.role;
  if (!email || !role || !ROLES.includes(role)) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  await setAdminRole(email, role === "none" ? null : role);
  await logAdminAction(owner as string, "admin.role.set", email, role);
  return Response.json({ ok: true, email, role });
}
