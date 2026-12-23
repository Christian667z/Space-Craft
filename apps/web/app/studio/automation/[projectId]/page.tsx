import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getProject } from "@/lib/projects";
import { listFunctions } from "@/lib/studio-functions";
import { listTables } from "@/lib/studio-database";
import { listRuns, listWorkflows } from "@/lib/studio-automation";
import "../../database/[projectId]/database-studio.css";
import "./automation-studio.css";
import AutomationStudio from "./automation-studio";

export const metadata: Metadata = { title: "Automation Studio - Space Craft" };

export default async function AutomationStudioPage({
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

  const [workflows, runs, tables, functions] = await Promise.all([
    listWorkflows(owner, projectId),
    listRuns(owner, projectId, undefined, 30),
    listTables(owner, projectId),
    listFunctions(owner, projectId),
  ]);

  return (
    <AutomationStudio
      projectId={projectId}
      projectName={project.name}
      initialWorkflows={workflows}
      initialRuns={runs}
      tables={tables.map((table) => ({
        id: table.id,
        name: table.name,
        columns: table.columns.map((column) => ({
          key: column.key,
          label: column.label,
        })),
      }))}
      functions={functions.map((fn) => ({ id: fn.id, name: fn.name }))}
    />
  );
}
