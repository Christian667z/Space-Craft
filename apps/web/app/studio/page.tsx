import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listProjects } from "@/lib/projects";
import StudioHub from "./studio-hub";
import "./hub.css";

export const metadata: Metadata = {
  title: "Studios - Space Craft",
  description:
    "One project, four studios: Design, Database, Backend and Automation.",
};

export default async function StudioHubPage() {
  const session = await auth();
  const owner = session?.user?.email;
  if (!owner) redirect("/signin");

  const projects = (await listProjects(owner)).map((project) => ({
    id: project.id,
    name: project.name,
    updatedAt: project.updatedAt,
  }));

  return <StudioHub user={owner} projects={projects} />;
}
