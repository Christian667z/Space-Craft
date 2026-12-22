import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getProject } from "@/lib/projects";
import { listTables } from "@/lib/studio-database";
import DatabaseStudio from "./database-studio";

export const metadata: Metadata = { title: "Database Studio - Space Craft" };

export default async function DatabaseStudioPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const project = await getProject(owner, projectId);
  if (!project) notFound();

  const tables = await listTables(owner, projectId);

  return (
    <DatabaseStudio
      projectId={projectId}
      projectName={project.name}
      initialTables={tables}
    />
  );
}
