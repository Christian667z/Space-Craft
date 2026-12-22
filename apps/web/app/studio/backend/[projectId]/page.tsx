import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { listEnvVars } from "@/lib/env-vars";
import { getProject } from "@/lib/projects";
import { listAppRoles, listAppUsers } from "@/lib/studio-auth";
import { listLogs, listRoutes } from "@/lib/studio-backend";
import { listTables } from "@/lib/studio-database";
import { buildDocs } from "@/lib/studio-docs";
import { listFunctions } from "@/lib/studio-functions";
import { listMiddleware } from "@/lib/studio-middleware";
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

  const [tables, routes, logs, envVars, functions, users, roles, middleware, docs] =
    await Promise.all([
      listTables(owner, projectId),
      listRoutes(owner, projectId),
      listLogs(owner, projectId),
      listEnvVars(owner, projectId),
      listFunctions(owner, projectId),
      listAppUsers(owner, projectId),
      listAppRoles(owner, projectId),
      listMiddleware(owner, projectId),
      buildDocs(owner, projectId),
    ]);

  return (
    <BackendStudio
      projectId={projectId}
      projectName={project.name}
      tables={tables.map((table) => ({ id: table.id, name: table.name }))}
      initialRoutes={routes}
      initialLogs={logs}
      initialEnvVars={envVars}
      initialFunctions={functions}
      initialUsers={users}
      initialRoles={roles}
      initialMiddleware={middleware}
      docs={docs}
    />
  );
}
