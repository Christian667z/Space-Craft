import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Base isolée : jamais celle du développement.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-test-")),
  "test.db",
);

const { getDatabase } = await import("./db");
const {
  deleteProject,
  getProject,
  listProjects,
  ProjectPermissionError,
  updateProjectMeta,
  upsertProject,
} = await import("./projects");

function projectDocument(name: string) {
  return {
    version: 1,
    id: "prj_doc",
    name,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    pages: [],
    theme: { colors: {}, fonts: {}, spacing: {}, radius: {} },
    assets: [],
    settings: { language: "en" },
  };
}

describe("projects storage", () => {
  it("creates a project with a ready preview", async () => {
    await upsertProject("owner@test.dev", {
      id: "prj_1",
      name: "First",
      document: projectDocument("First"),
      previewHtml: "<html>preview</html>",
    });
    const stored = await getProject("owner@test.dev", "prj_1");
    expect(stored?.name).toBe("First");
    expect(stored?.previewHtml).toBe("<html>preview</html>");
    expect(stored?.previewStatus).toBe("ready");
  });

  it("invalidates the preview when a document is saved without one", async () => {
    await upsertProject("owner@test.dev", {
      id: "prj_1",
      name: "First",
      document: projectDocument("v2"),
    });
    const stored = await getProject("owner@test.dev", "prj_1");
    // Jamais d'ancienne miniature présentée comme actuelle.
    expect(stored?.previewHtml).toBeUndefined();
    expect(stored?.previewStatus).toBe("failed");
  });

  it("protects shared organization projects by role", async () => {
    const database = getDatabase();
    const now = new Date().toISOString();
    database
      .prepare(
        "INSERT INTO organizations (id, name, owner, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("org_1", "Test Org", "owner@test.dev", now);
    database
      .prepare(
        "INSERT INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("org_1", "owner@test.dev", "owner", now);
    database
      .prepare(
        "INSERT INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("org_1", "member@test.dev", "member", now);

    await upsertProject("owner@test.dev", {
      id: "prj_org",
      name: "Shared",
      document: projectDocument("Shared"),
      orgId: "org_1",
    });

    // Le membre voit le projet partagé…
    const visible = await listProjects("member@test.dev");
    expect(visible.some((project) => project.id === "prj_org")).toBe(true);

    // …mais ne peut ni le modifier…
    await expect(
      upsertProject("member@test.dev", {
        id: "prj_org",
        name: "Hacked",
        document: projectDocument("Hacked"),
      }),
    ).rejects.toBeInstanceOf(ProjectPermissionError);

    // …ni le supprimer. L'owner de l'organisation, si.
    expect(await deleteProject("member@test.dev", "prj_org")).toBe(false);
    expect(await deleteProject("owner@test.dev", "prj_org")).toBe(true);
  });

  it("refuses access, rename and deletion to a stranger", async () => {
    await upsertProject("owner2@test.dev", {
      id: "prj_private",
      name: "Private",
      document: projectDocument("Private"),
    });
    expect(
      await getProject("stranger@test.dev", "prj_private"),
    ).toBeUndefined();
    expect(await deleteProject("stranger@test.dev", "prj_private")).toBe(false);
    expect(
      await updateProjectMeta("stranger@test.dev", "prj_private", {
        name: "Hijacked",
      }),
    ).toBeUndefined();
  });

  it("only lets org admins move shared projects between workspaces", async () => {
    const database = getDatabase();
    const now = new Date().toISOString();
    database
      .prepare(
        "INSERT INTO organizations (id, name, owner, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("org_2", "Second Org", "owner@test.dev", now);
    database
      .prepare(
        "INSERT INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("org_2", "member@test.dev", "member", now);
    database
      .prepare(
        "INSERT INTO organization_members (org_id, member, role, created_at) VALUES (?, ?, ?, ?)",
      )
      .run("org_2", "owner@test.dev", "member", now);

    await upsertProject("owner@test.dev", {
      id: "prj_move",
      name: "Movable",
      document: projectDocument("Movable"),
      orgId: "org_1",
    });

    // Membre des deux orgs mais simple membre de l'org source → refusé.
    expect(
      await updateProjectMeta("member@test.dev", "prj_move", { orgId: "org_2" }),
    ).toBeUndefined();

    // Owner de l'org source → autorisé.
    const moved = await updateProjectMeta("owner@test.dev", "prj_move", {
      orgId: "org_2",
    });
    expect(moved?.orgId).toBe("org_2");
  });
});
