import { auth } from "@/auth";
import { deleteProject, getProject, summary, upsertProject } from "@/lib/projects";
import { projectSchema } from "@spacecraft/studio-core";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const stored = await getProject(owner, id);
  if (!stored) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return Response.json({
    project: { ...summary(stored), document: stored.document },
  });
}

export async function PUT(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    document?: unknown;
  } | null;
  if (!body?.name || !body.document) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  const parsed = projectSchema.safeParse(body.document);
  if (!parsed.success) {
    return Response.json({ error: "Invalid project document" }, { status: 400 });
  }
  const stored = await upsertProject(owner, {
    id,
    name: body.name,
    document: body.document,
  });
  return Response.json({ project: summary(stored) });
}

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const stored = await getProject(owner, id);
  if (!stored) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as {
    name?: string;
  } | null;
  const name = (body?.name ?? "").trim();
  if (!name || name.length > 60) {
    return Response.json(
      { error: "Name is required (max 60 characters)" },
      { status: 400 },
    );
  }
  await upsertProject(owner, { id, name, document: stored.document });
  return Response.json({ project: { id, name } });
}

export async function DELETE(_request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const deleted = await deleteProject(owner, id);
  return Response.json({ deleted });
}
