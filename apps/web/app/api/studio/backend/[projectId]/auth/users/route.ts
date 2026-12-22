import { auth } from "@/auth";
import {
  createAppUser,
  listAppUsers,
} from "@/lib/studio-auth";
import { studioErrorResponse } from "@/lib/studio-database";

type Context = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  try {
    return Response.json({ users: await listAppUsers(owner, projectId) });
  } catch (error) {
    return studioErrorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { projectId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    email?: string;
    password?: string;
    name?: string;
    roleIds?: string[];
  } | null;
  try {
    const user = await createAppUser(owner, projectId, {
      email: body?.email ?? "",
      password: body?.password ?? "",
      name: body?.name,
      roleIds: body?.roleIds,
    });
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    return studioErrorResponse(error);
  }
}
