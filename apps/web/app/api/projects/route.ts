import { auth } from "@/auth";
import { getEffectivePlanId } from "@/lib/billing";
import { getOrganization, memberRole } from "@/lib/organizations";
import { limitsFor } from "@/lib/plans";
import { renderProjectPreview } from "@/lib/preview";
import {
  countOrgProjects,
  countOwnedProjects,
  getProject,
  listProjects,
  ProjectPermissionError,
  summary,
  upsertProject,
} from "@/lib/projects";
import { projectSchema } from "@spacecraft/studio-core";

export async function GET() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const projects = await listProjects(owner);
  return Response.json({ projects: projects.map(summary) });
}

export async function POST(request: Request) {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    id?: string;
    name?: string;
    document?: unknown;
    orgId?: string;
  } | null;
  if (!body?.id || !body.name || !body.document) {
    return Response.json({ error: "Invalid payload" }, { status: 400 });
  }
  const parsed = projectSchema.safeParse(body.document);
  if (!parsed.success) {
    return Response.json({ error: "Invalid project document" }, { status: 400 });
  }

  const existing = await getProject(owner, body.id);
  if (!existing) {
    // Nouveau projet : appliquer la limite du plan.
    if (body.orgId) {
      const organization = await getOrganization(body.orgId);
      if (!organization) {
        return Response.json({ error: "Organization not found" }, { status: 404 });
      }
      if (!(await memberRole(body.orgId, owner))) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      const planId = await getEffectivePlanId(organization.owner);
      const limits = limitsFor(planId);
      const count = await countOrgProjects(body.orgId);
      if (count >= limits.projects) {
        return Response.json(
          {
            error: "project_limit",
            message: `The ${planId} plan allows ${limits.projects} project(s) per workspace. Upgrade to create more.`,
          },
          { status: 403 },
        );
      }
    } else {
      const planId = await getEffectivePlanId(owner);
      const limits = limitsFor(planId);
      const count = await countOwnedProjects(owner);
      if (count >= limits.projects) {
        return Response.json(
          {
            error: "project_limit",
            message: `Your ${planId} plan allows ${limits.projects} project(s). Upgrade to create more.`,
          },
          { status: 403 },
        );
      }
    }
  }

  try {
    const stored = await upsertProject(owner, {
      id: body.id,
      name: body.name,
      document: body.document,
      orgId: body.orgId,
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
