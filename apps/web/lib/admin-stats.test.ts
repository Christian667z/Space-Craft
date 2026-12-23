import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-admin-")),
  "test.db",
);

const { getAdminRole, getAdminStats, setAdminRole } = await import("./admin");
const { upsertProject } = await import("./projects");

describe("admin", () => {
  it("aggregates real platform data (no sample values)", async () => {
    await upsertProject("admin@test.dev", {
      id: "prj_admin_1",
      name: "Admin project",
      document: {},
      previewHtml: "<html>preview</html>",
    });

    const stats = await getAdminStats();
    expect(stats.projects).toBe(1);
    expect(stats.publishedSites).toBe(0);
    expect(stats.deployments).toBe(0);
    expect(stats.templates).toEqual({
      total: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      draft: 0,
    });
    expect(stats.revenueCompleted).toBe(0);
    expect(stats.payoutsRequestedAmount).toBe(0);
    expect(stats.studio).toEqual({
      tables: 0,
      records: 0,
      backendRoutes: 0,
      appUsers: 0,
      workflows: 0,
    });
  });

  it("stores and removes admin roles", async () => {
    expect(await getAdminRole("role@test.dev")).toBeNull();
    await setAdminRole("role@test.dev", "moderator");
    expect(await getAdminRole("role@test.dev")).toBe("moderator");
    await setAdminRole("role@test.dev", "super_admin");
    expect(await getAdminRole("role@test.dev")).toBe("super_admin");
    await setAdminRole("role@test.dev", null);
    expect(await getAdminRole("role@test.dev")).toBeNull();
  });
});
