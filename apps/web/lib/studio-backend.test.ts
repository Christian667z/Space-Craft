import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Base isolée : jamais celle du développement.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-backend-")),
  "test.db",
);

const { upsertProject } = await import("./projects");
const { createTable } = await import("./studio-database");
const { createRoute, executeRoute, listLogs, matchPath, recordLog } =
  await import("./studio-backend");

const owner = "backend@test.dev";
const projectId = "prj_backend";
let counter = 0;

async function makeTable() {
  await upsertProject(owner, { id: projectId, name: "Backend test", document: {} });
  counter++;
  return createTable(owner, projectId, {
    name: `Products ${counter}`,
    columns: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "price", label: "Price", type: "number" },
    ],
  });
}

describe("Backend Studio", () => {
  it("matches path parameters", () => {
    expect(matchPath("/products/:id", "/products/rec_1")).toEqual({ id: "rec_1" });
    expect(matchPath("/products", "/products/rec_1")).toBeUndefined();
    expect(matchPath("/products/:id", "/orders/rec_1")).toBeUndefined();
  });

  it("validates route creation and permissions", async () => {
    const table = await makeTable();
    // une opération get exige un :id
    await expect(
      createRoute(owner, projectId, {
        method: "GET",
        path: "/items",
        tableId: table.id,
        operation: "get",
      }),
    ).rejects.toMatchObject({ code: "invalid" });

    const route = await createRoute(owner, projectId, {
      method: "GET",
      path: "/items",
      tableId: table.id,
      operation: "list",
    });
    expect(route.path).toBe("/items");

    await expect(
      createRoute(owner, projectId, {
        method: "GET",
        path: "/items",
        tableId: table.id,
        operation: "list",
      }),
    ).rejects.toMatchObject({ code: "conflict" });

    // un étranger n'a pas accès au projet
    await expect(
      createRoute("stranger@test.dev", projectId, {
        method: "GET",
        path: "/other",
        tableId: table.id,
        operation: "list",
      }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("executes list, create, get, update and delete against real records", async () => {
    const table = await makeTable();
    await createRoute(owner, projectId, {
      method: "GET",
      path: "/shop",
      tableId: table.id,
      operation: "list",
    });
    await createRoute(owner, projectId, {
      method: "POST",
      path: "/shop",
      tableId: table.id,
      operation: "create",
    });
    await createRoute(owner, projectId, {
      method: "GET",
      path: "/shop/:id",
      tableId: table.id,
      operation: "get",
    });
    await createRoute(owner, projectId, {
      method: "PATCH",
      path: "/shop/:id",
      tableId: table.id,
      operation: "update",
    });
    await createRoute(owner, projectId, {
      method: "DELETE",
      path: "/shop/:id",
      tableId: table.id,
      operation: "delete",
    });

    const created = await executeRoute(
      projectId,
      "POST",
      "/shop",
      new URLSearchParams(),
      { data: { name: "Griot", price: 7 } },
    );
    expect(created.status).toBe(201);
    const recordId = (created.body as { data: { id: string } }).data.id;

    const listed = await executeRoute(
      projectId,
      "GET",
      "/shop",
      new URLSearchParams("limit=5"),
      null,
    );
    expect(listed.status).toBe(200);
    expect((listed.body as { total: number }).total).toBe(1);

    const fetched = await executeRoute(
      projectId,
      "GET",
      `/shop/${recordId}`,
      new URLSearchParams(),
      null,
    );
    expect(fetched.status).toBe(200);

    const updated = await executeRoute(
      projectId,
      "PATCH",
      `/shop/${recordId}`,
      new URLSearchParams(),
      { data: { price: 9 } },
    );
    expect(
      (updated.body as { data: { data: { price: number } } }).data.data.price,
    ).toBe(9);

    const deleted = await executeRoute(
      projectId,
      "DELETE",
      `/shop/${recordId}`,
      new URLSearchParams(),
      null,
    );
    expect(deleted.status).toBe(200);

    // validation serveur : prix invalide
    const invalid = await executeRoute(
      projectId,
      "POST",
      "/shop",
      new URLSearchParams(),
      { data: { name: "Bad", price: "abc" } },
    );
    expect(invalid.status).toBe(400);

    // route inconnue
    const unknown = await executeRoute(
      projectId,
      "GET",
      "/nope",
      new URLSearchParams(),
      null,
    );
    expect(unknown.status).toBe(404);
  });

  it("records execution logs", async () => {
    recordLog(projectId, "GET", "/shop", 200, 12);
    const logs = await listLogs(owner, projectId);
    expect(logs.some((log) => log.path === "/shop")).toBe(true);
  });
});
