import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-deploy-")),
  "test.db",
);

const { upsertProject } = await import("./projects");
const { createElement, createPage, createProject } = await import(
  "@spacecraft/studio-core"
);
const {
  getActiveDeployment,
  listDeployments,
  publishDeployment,
  publishedFiles,
  rollbackDeployment,
  unpublishProject,
} = await import("./deployments");

const owner = "deploy@test.dev";
const projectId = "prj_deploy_test";

function projectDocument(title: string) {
  const project = createProject("My Restaurant");
  project.id = projectId;
  project.settings.language = "fr";
  const home = project.pages[0];
  home.title = title;
  home.root.children = [
    createElement("section", {
      children: [
        createElement("heading", {
          props: { text: title, level: 1 },
          styles: { base: {} },
        }),
      ],
      styles: { base: {} },
    }),
  ];
  const menu = createPage("Menu", "/menu");
  menu.root.children = [
    createElement("heading", {
      props: { text: "Menu", level: 1 },
      styles: { base: {} },
    }),
  ];
  project.pages.push(menu);
  return project;
}

describe("full-stack publication", () => {
  it("publishes versions, rolls back and unpublishes", async () => {
    await upsertProject(owner, {
      id: projectId,
      name: "My Restaurant",
      document: projectDocument("Bienvenue v1"),
    });

    const v1 = await publishDeployment(owner, projectId);
    expect(v1.version).toBe(1);
    expect(v1.status).toBe("published");
    expect(v1.url).toBe(`/p/${v1.slug}/`);
    expect(v1.slug).toMatch(/^my-restaurant-[a-z0-9]+$/);

    // Nouvelle version : l'ancienne est archivée.
    await upsertProject(owner, {
      id: projectId,
      name: "My Restaurant",
      document: projectDocument("Bienvenue v2"),
    });
    const v2 = await publishDeployment(owner, projectId);
    expect(v2.version).toBe(2);
    const versions = await listDeployments(owner, projectId);
    expect(versions.map((item) => [item.version, item.status])).toEqual([
      [2, "published"],
      [1, "archived"],
    ]);

    // Le runtime public sert la version publiée (v2).
    const active = await getActiveDeployment(v1.slug);
    expect(active?.deployment.version).toBe(2);
    expect(JSON.stringify(active?.document)).toContain("Bienvenue v2");

    // Rollback vers v1.
    await rollbackDeployment(owner, projectId, v1.id);
    const afterRollback = await getActiveDeployment(v1.slug);
    expect(afterRollback?.deployment.version).toBe(1);
    expect(JSON.stringify(afterRollback?.document)).toContain("Bienvenue v1");

    // Dépublier rend le slug inactif.
    expect(await unpublishProject(owner, projectId)).toBe(true);
    expect(await getActiveDeployment(v1.slug)).toBeUndefined();
  });

  it("serves the published snapshot with the live API base", async () => {
    await upsertProject(owner, {
      id: "prj_deploy_files",
      name: "Files",
      document: projectDocument("Home"),
    });
    const deployment = await publishDeployment(owner, "prj_deploy_files");
    const active = await getActiveDeployment(deployment.slug);
    expect(active).toBeDefined();
    const files = publishedFiles(active!.document, active!.projectId)!;
    expect(files["index.html"]).toContain("<h1");
    expect(files["menu.html"]).toBeTruthy();
    expect(files["assets/js/main.js"]).toBeUndefined(); // aucune animation/binding
    expect(files["assets/css/styles.css"]).toBeTruthy();
  });

  it("enforces permissions and rejects invalid documents", async () => {
    await upsertProject(owner, {
      id: "prj_deploy_perm",
      name: "Perm",
      document: projectDocument("Perm"),
    });
    const deployment = await publishDeployment(owner, "prj_deploy_perm");

    await expect(
      publishDeployment("stranger@test.dev", "prj_deploy_perm"),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      rollbackDeployment("stranger@test.dev", "prj_deploy_perm", deployment.id),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      unpublishProject("stranger@test.dev", "prj_deploy_perm"),
    ).rejects.toMatchObject({ code: "not_found" });

    await upsertProject(owner, {
      id: "prj_deploy_invalid",
      name: "Invalid",
      document: { not: "a project" },
    });
    await expect(
      publishDeployment(owner, "prj_deploy_invalid"),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});
