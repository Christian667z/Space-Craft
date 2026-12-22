import { auth } from "@/auth";
import { getEffectivePlanId } from "@/lib/billing";
import { getOrganization } from "@/lib/organizations";
import { limitsFor } from "@/lib/plans";
import { renderProjectPreview } from "@/lib/preview";
import {
  countOrgProjects,
  countOwnedProjects,
  getProject,
  summary,
  upsertProject,
} from "@/lib/projects";
import { cloneProjectWithNewIds, projectSchema, type Project } from "@spacecraft/studio-core";

type Context = { params: Promise<{ id: string }> };

/** Duplique un projet (avec de nouveaux identifiants) en respectant les limites du plan. */
export async function POST(_request: Request, context: Context) {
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
  const parsed = projectSchema.safeParse(stored.document);
  if (!parsed.success) {
    return Response.json({ error: "Invalid project document" }, { status: 400 });
  }

  if (stored.orgId) {
    const organization = await getOrganization(stored.orgId);
    const planId = organization
      ? await getEffectivePlanId(organization.owner)
      : "free";
    const limit = limitsFor(planId).projects;
    if ((await countOrgProjects(stored.orgId)) >= limit) {
      return Response.json(
        { error: "project_limit", message: "Workspace project limit reached. Upgrade to create more." },
        { status: 403 },
      );
    }
  } else {
    const limit = limitsFor(await getEffectivePlanId(owner)).projects;
    if ((await countOwnedProjects(owner)) >= limit) {
      return Response.json(
        { error: "project_limit", message: "Your plan allows fewer projects. Upgrade to create more." },
        { status: 403 },
      );
    }
  }

  const copy = cloneProjectWithNewIds(parsed.data as unknown as Project);
  const duplicated = await upsertProject(owner, {
    id: copy.id,
    name: copy.name,
    document: copy,
    orgId: stored.orgId,
    previewHtml: renderProjectPreview(copy),
  });
  return Response.json({ project: summary(duplicated) }, { status: 201 });
}
