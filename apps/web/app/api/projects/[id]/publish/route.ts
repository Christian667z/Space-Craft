import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/auth";
import { getEffectivePlanId } from "@/lib/billing";
import { limitsFor } from "@/lib/plans";
import { getProject, recordPublishedSite } from "@/lib/projects";
import { exportPageToHtml } from "@spacecraft/components";
import { projectSchema, slugify, type Project } from "@spacecraft/studio-core";

const BRANDING_BAR = `<div style="padding: 12px; text-align: center; font: 12px system-ui, sans-serif; background: #111114; color: #FDFDFF">
  Made with <strong style="color: #C6FB00">Space Craft</strong>
</div>`;

function injectBranding(html: string): string {
  return html.includes("</body>")
    ? html.replace("</body>", `${BRANDING_BAR}\n</body>`)
    : `${html}\n${BRANDING_BAR}`;
}

type Context = { params: Promise<{ id: string }> };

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
  const project = parsed.data as unknown as Project;

  const slug = `${slugify(project.name)}-${project.id.slice(-4)}`;
  const directory = path.join(process.cwd(), "data", "published", slug);
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });

  // Bandeau de marque sur les sites publiés des plans gratuits.
  const limits = limitsFor(getEffectivePlanId(stored.owner));

  const files: string[] = [];
  for (const page of project.pages) {
    const html = exportPageToHtml(project, page.id);
    const finalHtml = limits.branding ? injectBranding(html) : html;
    const fileName =
      page.path === "/"
        ? "index.html"
        : `${page.path.replace(/^\//, "").replace(/\//g, "-")}.html`;
    await writeFile(path.join(directory, fileName), finalHtml, "utf8");
    files.push(fileName);
  }

  const url = `/sites/${slug}/`;
  await recordPublishedSite(owner, project.id, slug, url);

  return Response.json({ slug, url, files });
}
