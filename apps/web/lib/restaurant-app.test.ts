import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Application restaurant réelle, sur une base isolée.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-restaurant-")),
  "test.db",
);
process.env.AUTH_SECRET = "test-secret-for-vitest";

const { upsertProject } = await import("./projects");
const {
  createRecord,
  createTable,
  deleteRecord,
  deleteTable,
  duplicateTable,
  exportRecords,
  getTable,
  importRecords,
  previewImport,
  previewTableUpdate,
  updateRecord,
  updateTable,
} = await import("./studio-database");
const {
  createRoute,
  executeRoute,
  listLogs,
  recordLog,
} = await import("./studio-backend");
const {
  createAppRole,
  createAppUser,
  appLogin,
  resolveAppSession,
} = await import("./studio-auth");
const { createFunction, executeFunction } = await import("./studio-functions");

const owner = "restaurant@test.dev";
const projectId = "prj_restaurant_test";

const pk = {
  key: "id",
  label: "ID",
  type: "text" as const,
  required: true,
  unique: true,
  primaryKey: true,
};

describe("Restaurant app - Database Studio", () => {
  it("creates related tables, enforces constraints and persists data", async () => {
    await upsertProject(owner, {
      id: projectId,
      name: "Restaurant Test",
      document: {},
    });

    const categories = await createTable(owner, projectId, {
      name: "categories",
      columns: [
        pk,
        { key: "name", label: "Name", type: "text", required: true, unique: true },
      ],
    });
    const products = await createTable(owner, projectId, {
      name: "products",
      columns: [
        pk,
        { key: "name", label: "Name", type: "text", required: true },
        { key: "price", label: "Price", type: "number", required: true },
        {
          key: "category",
          label: "Category",
          type: "reference",
          reference: { tableId: categories.id, column: "id" },
        },
      ],
    });

    // Métadonnées de relation et de clé primaire réellement stockées.
    expect(products.columns.find((column) => column.key === "id")?.primaryKey).toBe(
      true,
    );
    expect(
      products.columns.find((column) => column.key === "category")?.reference
        ?.tableId,
    ).toBe(categories.id);

    const category = await createRecord(owner, projectId, categories.id, {
      id: "cat-plats",
      name: "Plats",
    });
    const product = await createRecord(owner, projectId, products.id, {
      id: "prod-griot",
      name: "Griot",
      price: 750,
      category: category.id,
    });

    // Contraintes : requis, type, unicité, référence existante.
    await expect(
      createRecord(owner, projectId, products.id, { id: "p2", name: "X" }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createRecord(owner, projectId, products.id, {
        id: "p3",
        name: "X",
        price: 1,
        category: "rec_missing",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createRecord(owner, projectId, categories.id, {
        id: "cat-dup",
        name: "Plats",
      }),
    ).rejects.toMatchObject({ code: "conflict" });

    // Modification d'enregistrement.
    const updated = await updateRecord(
      owner,
      projectId,
      products.id,
      product.id,
      { price: 800 },
    );
    expect(updated.data.price).toBe(800);

    // Intégrité référentielle : suppression bloquée tant que la relation existe.
    await expect(
      deleteRecord(owner, projectId, categories.id, category.id),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(deleteTable(owner, projectId, categories.id)).rejects.toMatchObject(
      { code: "conflict" },
    );

    // Après suppression du produit, la catégorie peut être supprimée.
    expect(await deleteRecord(owner, projectId, products.id, product.id)).toBe(
      true,
    );
    expect(await deleteRecord(owner, projectId, categories.id, category.id)).toBe(
      true,
    );

    // Persistance : relecture depuis la base (comme après actualisation).
    expect((await getTable(owner, projectId, products.id)).recordCount).toBe(0);
  });

  it("modifies tables with a preview and round-trips import/export", async () => {
    const table = await createTable(owner, projectId, {
      name: "menu",
      columns: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "price", label: "Price", type: "number" },
      ],
    });
    await createRecord(owner, projectId, table.id, { name: "Griot", price: 750 });
    await createRecord(owner, projectId, table.id, { name: "Jus", price: 250 });

    // Aperçu de migration avant modification du schéma.
    const preview = await previewTableUpdate(owner, projectId, table.id, {
      columns: [...table.columns, { key: "stock", label: "Stock", type: "number" }],
    });
    expect(preview.added.map((column) => column.key)).toEqual(["stock"]);
    const updated = await updateTable(owner, projectId, table.id, {
      columns: [...table.columns, { key: "stock", label: "Stock", type: "number" }],
    });
    expect(updated.columns.map((column) => column.key)).toContain("stock");

    // Export CSV puis import dans une copie avec mapping.
    const exported = await exportRecords(owner, projectId, table.id, "csv");
    expect(exported.content).toContain("Griot");
    const copy = await duplicateTable(owner, projectId, table.id, false);
    const importPreview = await previewImport(
      owner,
      projectId,
      copy.id,
      "csv",
      exported.content,
    );
    expect(importPreview.totalRows).toBe(2);
    expect(importPreview.mapping.name).toBe("name");
    const result = await importRecords(
      owner,
      projectId,
      copy.id,
      "csv",
      exported.content,
      { mapping: importPreview.mapping },
    );
    expect(result.imported).toBe(2);
    expect((await getTable(owner, projectId, copy.id)).recordCount).toBe(2);

    // Import atomique : une ligne invalide annule tout.
    const atomic = await importRecords(
      owner,
      projectId,
      copy.id,
      "csv",
      "name,price\nOk,1\nBad,abc\n",
      { mode: "atomic" },
    );
    expect(atomic.aborted).toBe(true);
    expect(atomic.imported).toBe(0);
    expect((await getTable(owner, projectId, copy.id)).recordCount).toBe(2);
  });

  it("serves the /products API from the real database (incl. PUT) with permissions", async () => {
    const table = await createTable(owner, projectId, {
      name: "api_products",
      columns: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "price", label: "Price", type: "number", required: true },
      ],
    });
    const griot = await createRecord(owner, projectId, table.id, {
      name: "Griot",
      price: 750,
    });
    await createRecord(owner, projectId, table.id, { name: "Jus", price: 250 });

    await createRoute(owner, projectId, {
      method: "GET",
      path: "/api-products",
      tableId: table.id,
      operation: "list",
    });
    await createRoute(owner, projectId, {
      method: "GET",
      path: "/api-products/:id",
      tableId: table.id,
      operation: "get",
    });
    await createRoute(owner, projectId, {
      method: "POST",
      path: "/api-products",
      tableId: table.id,
      operation: "create",
    });
    await createRoute(owner, projectId, {
      method: "PUT",
      path: "/api-products/:id",
      tableId: table.id,
      operation: "update",
    });
    await createRoute(owner, projectId, {
      method: "DELETE",
      path: "/api-products/:id",
      tableId: table.id,
      operation: "delete",
    });

    // Les données viennent bien de Database Studio.
    const list = await executeRoute(
      projectId,
      "GET",
      "/api-products",
      new URLSearchParams(),
      null,
      {},
    );
    expect(list.status).toBe(200);
    expect((list.body as { total: number }).total).toBe(2);

    const one = await executeRoute(
      projectId,
      "GET",
      `/api-products/${griot.id}`,
      new URLSearchParams(),
      null,
      {},
    );
    expect(one.status).toBe(200);
    expect((one.body as { data: { data: { name: string } } }).data.data.name).toBe(
      "Griot",
    );

    const created = await executeRoute(
      projectId,
      "POST",
      "/api-products",
      new URLSearchParams(),
      { data: { name: "Pen patat", price: 400 } },
      {},
    );
    expect(created.status).toBe(201);
    const newId = (
      created.body as { data: { id: string } }
    ).data.id;

    const put = await executeRoute(
      projectId,
      "PUT",
      `/api-products/${newId}`,
      new URLSearchParams(),
      { data: { price: 450 } },
      {},
    );
    expect(put.status).toBe(200);
    expect(
      (put.body as { data: { data: { price: number } } }).data.data.price,
    ).toBe(450);

    const deleted = await executeRoute(
      projectId,
      "DELETE",
      `/api-products/${newId}`,
      new URLSearchParams(),
      null,
      {},
    );
    expect(deleted.status).toBe(200);
    expect((await getTable(owner, projectId, table.id)).recordCount).toBe(2);

    // Permissions : rôle applicatif exigé.
    const role = await createAppRole(owner, projectId, "staff");
    await createAppUser(owner, projectId, {
      email: "staff@test.dev",
      password: "password123",
      roleIds: [role.id],
    });
    await createRoute(owner, projectId, {
      method: "GET",
      path: "/staff/api-products",
      tableId: table.id,
      operation: "list",
      access: "authenticated",
      requiredRole: "staff",
    });
    const anonymous = await executeRoute(
      projectId,
      "GET",
      "/staff/api-products",
      new URLSearchParams(),
      null,
      {},
    );
    expect(anonymous.status).toBe(401);

    const login = await appLogin(projectId, {
      email: "staff@test.dev",
      password: "password123",
    });
    const identity = await resolveAppSession(
      projectId,
      (login.body as { token: string }).token,
    );
    const allowed = await executeRoute(
      projectId,
      "GET",
      "/staff/api-products",
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: identity },
    );
    expect(allowed.status).toBe(200);

    // Fonction sandbox + journal d'exécution.
    await createFunction(owner, projectId, {
      name: "Health",
      method: "GET",
      path: "/health",
      code: `return { status: 200, body: { ok: true, hasSecret: typeof input.env.SHOP_NAME } };`,
    });
    const fn = await executeFunction(projectId, "GET", "/health", {
      query: {},
      body: null,
    });
    expect(fn?.ok).toBe(true);
    expect((fn?.body as { ok: boolean }).ok).toBe(true);

    await recordLog(projectId, "GET", "/health", 200, 12);
    const logs = await listLogs(owner, projectId);
    expect(logs.some((log) => log.path === "/health" && log.status === 200)).toBe(
      true,
    );
  });
});
