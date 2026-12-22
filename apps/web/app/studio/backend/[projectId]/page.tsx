import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getProject } from "@/lib/projects";
import { listLogs, listRoutes } from "@/lib/studio-backend";
import { listTables } from "@/lib/studio-database";
import "../../database/[projectId]/database-studio.css";
import "./backend-studio.css";
import BackendStudio from "./backend-studio";

export const metadata: Metadata = { title: "Backend Studio - Space Craft" };

export default async function BackendStudioPage({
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
  const routes = await listRoutes(owner, projectId);
  const logs = await listLogs(owner, projectId);

  return (
    <BackendStudio
      projectId={projectId}
      projectName={project.name}
      tables={tables.map((table) => ({ id: table.id, name: table.name }))}
      initialRoutes={routes}
      initialLogs={logs}
    />
  );
}
