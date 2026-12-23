import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/auth";
import { getEffectivePlanId } from "@/lib/billing";
import { limitsFor } from "@/lib/plans";
import { isEmailVerified } from "@/lib/users";
import { getProject, recordPublishedSite } from "@/lib/projects";
import { publishDeployment } from "@/lib/deployments";
import { exportSite } from "@spacecraft/components";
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
  // Les comptes dont l'email n'est pas vérifié ne peuvent pas publier.
  if (!isEmailVerified(owner)) {
    return Response.json(
      {
        error: "email_not_verified",
        message: "Confirm your email address before publishing.",
      },
      { status: 403 },
    );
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
  await mkdir(directory, { recursive: true });

  // Archive la version courante avant de publier la nouvelle (rollback possible).
  const versionsRoot = path.join(directory, "versions");
  const existingEntries = (await readdir(directory)).filter(
    (entry) => entry !== "versions",
  );
  if (existingEntries.length) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const archive = path.join(versionsRoot, stamp);
    await mkdir(archive, { recursive: true });
    for (const entry of existingEntries) {
      await cp(path.join(directory, entry), path.join(archive, entry), {
        recursive: true,
      });
    }
    // Conserve les 10 dernières versions.
    const versions = (await readdir(versionsRoot)).sort();
    for (const old of versions.slice(0, Math.max(0, versions.length - 10))) {
      await rm(path.join(versionsRoot, old), { recursive: true, force: true });
    }
    for (const entry of existingEntries) {
      await rm(path.join(directory, entry), { recursive: true, force: true });
    }
  }

  // Bandeau de marque sur les sites publiés des plans gratuits.
  const limits = limitsFor(await getEffectivePlanId(stored.owner));

  const files: string[] = [];
  const siteFiles = exportSite(project);
  for (const [fileName, content] of Object.entries(siteFiles)) {
    const target = path.join(directory, fileName);
    await mkdir(path.dirname(target), { recursive: true });
    const finalContent =
      limits.branding && fileName.endsWith(".html")
        ? injectBranding(content)
        : content;
    await writeFile(target, finalContent, "utf8");
    files.push(fileName);
  }

  const url = `/sites/${slug}/`;
  await recordPublishedSite(owner, project.id, slug, url);
  // Publication full-stack versionnée (snapshot servi sur /p/<slug>/).
  const deployment = await publishDeployment(owner, stored.id);

  return Response.json({ slug, url, files, deployment });
}
