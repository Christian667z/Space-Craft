import { auth } from "@/auth";
import {
  deleteProject,
  getProject,
  ProjectPermissionError,
  summary,
  updateProjectMeta,
  upsertProject,
} from "@/lib/projects";
import { renderProjectPreview } from "@/lib/preview";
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
  try {
    const stored = await upsertProject(owner, {
      id,
      name: body.name,
      document: body.document,
      previewHtml: renderProjectPreview(body.document),
    });
    return Response.json({ project: summary(stored) });
  } catch (error) {
    if (error instanceof ProjectPermissionError) {
      return Response.json({ error: error.message }, { status: 403 });
    }
    throw error;
  }
}

export async function PATCH(request: Request, context: Context) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    orgId?: string | null;
  } | null;
  if (body?.name !== undefined) {
    const name = body.name.trim();
    if (!name || name.length > 60) {
      return Response.json(
        { error: "Name is required (max 60 characters)" },
        { status: 400 },
      );
    }
  }
  // Une simple renommage ne touche pas au document : la miniature reste valable.
  const updated = await updateProjectMeta(owner, id, {
    name: body?.name,
    orgId: body?.orgId,
  });
  if (!updated) {
    return Response.json({ error: "Not found or forbidden" }, { status: 404 });
  }
  return Response.json({ project: summary(updated) });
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
