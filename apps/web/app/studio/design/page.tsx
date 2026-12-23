import type { Metadata } from "next";
import { auth } from "@/auth";
import { getEffectivePlanId } from "@/lib/billing";
import { getProject } from "@/lib/projects";
import { projectSchema, type Project } from "@spacecraft/studio-core";
import StudioApp from "../studio-app";

export const metadata: Metadata = {
  title: "Design Studio - Space Craft",
  description: "Build, customize and export your website visually.",
};

export default async function DesignStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const session = await auth();
  const owner = session?.user?.email ?? null;
  const { project: projectId } = await searchParams;

  let initialProject: Project | null = null;
  if (owner && projectId) {
    const stored = await getProject(owner, projectId);
    if (stored) {
      const parsed = projectSchema.safeParse(stored.document);
      if (parsed.success) initialProject = parsed.data as unknown as Project;
    }
  }

  return (
    <StudioApp
      user={owner}
      initialProject={initialProject}
      planId={await getEffectivePlanId(owner)}
      projectId={projectId ?? null}
    />
  );
}
