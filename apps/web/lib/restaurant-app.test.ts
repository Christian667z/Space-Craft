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
  checkIntegrity,
  deleteRecords,
  deleteRecord,
  deleteTable,
  duplicateTable,
  exportRecords,
  getTable,
  importRecords,
  listRecords,
  previewImport,
  previewTableUpdate,
  updateRecord,
  updateTable,
} = await import("./studio-database");
const { getDb } = await import("./db");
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
      createRecord(owner, projectId, products.id, { id: "p2", name: "x_table" }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      createRecord(owner, projectId, products.id, {
        id: "p3",
        name: "x_table",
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

    // Mauvais rôle : refusé.
    const forbidden = await executeRoute(
      projectId,
      "GET",
      "/staff/api-products",
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: { ...identity!, roles: [] } },
    );
    expect(forbidden.status).toBe(403);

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

  it("audits integrity across every relation", async () => {
    const project = "prj_integrity_test";
    await upsertProject(owner, {
      id: project,
      name: "Integrity",
      document: {},
    });
    const users = await createTable(owner, project, {
      name: "users",
      columns: [
        pk,
        { key: "email", label: "Email", type: "text", required: true, unique: true },
      ],
    });
    const posts = await createTable(owner, project, {
      name: "posts",
      columns: [
        pk,
        {
          key: "author",
          label: "Author",
          type: "reference",
          required: true,
          reference: { tableId: users.id, column: "id" },
        },
        { key: "title", label: "Title", type: "text", required: true },
      ],
    });
    const comments = await createTable(owner, project, {
      name: "comments",
      columns: [
        pk,
        {
          key: "post",
          label: "Post",
          type: "reference",
          reference: { tableId: posts.id, column: "id" },
        },
        {
          key: "author",
          label: "Author",
          type: "reference",
          reference: { tableId: users.id, column: "id" },
        },
      ],
    });
    const user = await createRecord(owner, project, users.id, {
      id: "u1",
      email: "a@test.dev",
    });
    const post = await createRecord(owner, project, posts.id, {
      id: "p1",
      author: user.id,
      title: "Hello",
    });
    await createRecord(owner, project, comments.id, {
      id: "c1",
      post: post.id,
      author: user.id,
    });

    const clean = await checkIntegrity(owner, project);
    expect(clean.issues).toEqual([]);
    expect(clean.tables).toBe(3);
    expect(clean.records).toBe(3);

    // Corruption volontaire, hors validation (comme une vieille donnée importée).
    const db = await getDb();
    const now = new Date().toISOString();
    const rawInsert = (id: string, tableId: string, data: unknown) =>
      db.run(
        "INSERT INTO studio_records (id, table_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
        [id, tableId, JSON.stringify(data), now, now],
      );
    await rawInsert("rec_bad_ref", comments.id, {
      id: "c2",
      post: "rec_missing",
      author: user.id,
    });
    await rawInsert("rec_dup", users.id, { id: "u2", email: "a@test.dev" });
    await rawInsert("rec_missing_required", posts.id, { id: "p2", author: user.id });

    const broken = await checkIntegrity(owner, project);
    expect(broken.issues.some((issue) => issue.kind === "missing-reference")).toBe(
      true,
    );
    expect(broken.issues.some((issue) => issue.kind === "duplicate-value")).toBe(
      true,
    );
    expect(broken.issues.some((issue) => issue.kind === "missing-required")).toBe(
      true,
    );
  });

  it("protects references with self, circular, multi-table and concurrent deletions", async () => {
    const project = "prj_refs_test";
    await upsertProject(owner, { id: project, name: "Refs", document: {} });

    // --- Auto-référence ---
    const people = await createTable(owner, project, {
      name: "people",
      columns: [pk, { key: "name", label: "Name", type: "text" }],
    });
    await updateTable(owner, project, people.id, {
      columns: [
        ...people.columns,
        {
          key: "manager",
          label: "Manager",
          type: "reference",
          reference: { tableId: people.id, column: "id" },
        },
      ],
    });
    const boss = await createRecord(owner, project, people.id, {
      id: "boss",
      name: "Boss",
    });
    const worker = await createRecord(owner, project, people.id, {
      id: "worker",
      name: "Worker",
      manager: boss.id,
    });
    await expect(
      deleteRecord(owner, project, people.id, boss.id),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await deleteRecord(owner, project, people.id, worker.id)).toBe(true);
    expect(await deleteRecord(owner, project, people.id, boss.id)).toBe(true);

    // --- Références circulaires A <-> B ---
    const a = await createTable(owner, project, {
      name: "circle_a",
      columns: [pk],
    });
    const b = await createTable(owner, project, {
      name: "circle_b",
      columns: [
        pk,
        {
          key: "a",
          label: "A",
          type: "reference",
          reference: { tableId: a.id, column: "id" },
        },
      ],
    });
    await updateTable(owner, project, a.id, {
      columns: [
        ...a.columns,
        {
          key: "b",
          label: "B",
          type: "reference",
          reference: { tableId: b.id, column: "id" },
        },
      ],
    });
    const ra = await createRecord(owner, project, a.id, { id: "a1" });
    const rb = await createRecord(owner, project, b.id, { id: "b1", a: ra.id });
    await updateRecord(owner, project, a.id, ra.id, { b: rb.id });

    // Cycle : les deux côtés sont bloqués tant que le cycle existe.
    await expect(
      deleteRecord(owner, project, a.id, ra.id),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      deleteRecord(owner, project, b.id, rb.id),
    ).rejects.toMatchObject({ code: "conflict" });

    // On casse le cycle, puis on supprime.
    await updateRecord(owner, project, b.id, rb.id, { a: "" });
    await deleteRecord(owner, project, a.id, ra.id);
    await deleteRecord(owner, project, b.id, rb.id);

    // --- Même cible référencée par plusieurs tables ---
    const target = await createTable(owner, project, {
      name: "target",
      columns: [pk],
    });
    const x = await createTable(owner, project, {
      name: "x_table",
      columns: [
        pk,
        {
          key: "target",
          label: "Target",
          type: "reference",
          reference: { tableId: target.id, column: "id" },
        },
      ],
    });
    const y = await createTable(owner, project, {
      name: "y_table",
      columns: [
        pk,
        {
          key: "target",
          label: "Target",
          type: "reference",
          reference: { tableId: target.id, column: "id" },
        },
      ],
    });
    const rt = await createRecord(owner, project, target.id, { id: "t1" });
    const rx = await createRecord(owner, project, x.id, { id: "x1", target: rt.id });
    const ry = await createRecord(owner, project, y.id, { id: "y1", target: rt.id });
    const blocked = await deleteRecord(owner, project, target.id, rt.id).catch(
      (error: Error) => error,
    );
    expect(blocked).toBeInstanceOf(Error);
    expect((blocked as Error).message).toContain("x_table.target");
    expect((blocked as Error).message).toContain("y_table.target");

    await deleteRecord(owner, project, x.id, rx.id);
    await deleteRecord(owner, project, y.id, ry.id);

    // --- Suppressions simultanées : une seule réussit ---
    const results = await Promise.allSettled([
      deleteRecord(owner, project, target.id, rt.id),
      deleteRecord(owner, project, target.id, rt.id),
    ]);
    const succeeded = results.filter(
      (result) => result.status === "fulfilled" && result.value === true,
    );
    expect(succeeded).toHaveLength(1);

    // --- Création de référence concurrente d'une suppression ---
    const rt2 = await createRecord(owner, project, target.id, { id: "t2" });
    await Promise.allSettled([
      createRecord(owner, project, x.id, { id: "x2", target: rt2.id }),
      deleteRecord(owner, project, target.id, rt2.id),
    ]);
    const report = await checkIntegrity(owner, project);
    // Invariant : jamais de référence orpheline, quel que soit l'ordre.
    expect(
      report.issues.filter((issue) => issue.kind === "missing-reference"),
    ).toEqual([]);
  });

  it("supports references to a unique column other than id", async () => {
    const project = "prj_ref_column_test";
    await upsertProject(owner, { id: project, name: "Ref column", document: {} });
    const suppliers = await createTable(owner, project, {
      name: "suppliers",
      columns: [
        pk,
        { key: "code", label: "Code", type: "text", required: true, unique: true },
        { key: "region", label: "Region", type: "text" },
      ],
    });
    const shipments = await createTable(owner, project, {
      name: "shipments",
      columns: [
        pk,
        {
          key: "supplier",
          label: "Supplier",
          type: "reference",
          reference: { tableId: suppliers.id, column: "code" },
        },
      ],
    });
    const supplier = await createRecord(owner, project, suppliers.id, {
      id: "s1",
      code: "SUP-1",
    });
    // La référence stocke la VALEUR de la colonne visée, pas le record id.
    const shipment = await createRecord(owner, project, shipments.id, {
      id: "sh1",
      supplier: "SUP-1",
    });
    expect((await checkIntegrity(owner, project)).issues).toEqual([]);

    // Valeur inconnue refusée à l'écriture.
    await expect(
      createRecord(owner, project, shipments.id, {
        id: "sh2",
        supplier: "SUP-404",
      }),
    ).rejects.toMatchObject({ code: "invalid" });

    // Une colonne non unique ne peut pas être référencée.
    const current = await getTable(owner, project, shipments.id);
    const invalid = await updateTable(owner, project, shipments.id, {
      columns: current.columns.map((column) =>
        column.key === "supplier"
          ? {
              ...column,
              reference: { tableId: suppliers.id, column: "region" },
            }
          : column,
      ),
    }).catch((error: Error) => error);
    expect(invalid).toBeInstanceOf(Error);
    expect((invalid as Error).message).toContain("unique");

    // Corruption brute : l'audit contrôle la colonne visée (code).
    const db = await getDb();
    const now = new Date().toISOString();
    await db.run(
      "INSERT INTO studio_records (id, table_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [
        "rec_bad_code",
        shipments.id,
        JSON.stringify({ id: "sh3", supplier: "SUP-404" }),
        now,
        now,
      ],
    );
    const report = await checkIntegrity(owner, project);
    expect(
      report.issues.some(
        (issue) =>
          issue.kind === "missing-reference" && issue.message.includes("code"),
      ),
    ).toBe(true);
    await db.run("DELETE FROM studio_records WHERE id = ?", ["rec_bad_code"]);

    // Suppression protégée par la valeur référencée, pas par le record id.
    await expect(
      deleteRecord(owner, project, suppliers.id, supplier.id),
    ).rejects.toMatchObject({ code: "conflict" });
    await deleteRecord(owner, project, shipments.id, shipment.id);
    await deleteRecord(owner, project, suppliers.id, supplier.id);
  });

  it("sorts records by column and deletes them in bulk", async () => {
    const project = "prj_sort_test";
    await upsertProject(owner, { id: project, name: "Sort", document: {} });
    const table = await createTable(owner, project, {
      name: "scores",
      columns: [
        { key: "name", label: "Name", type: "text" },
        { key: "score", label: "Score", type: "number" },
      ],
    });
    for (const [name, score] of [
      ["b", 2],
      ["a", 3],
      ["c", 1],
    ] as const) {
      await createRecord(owner, project, table.id, { name, score });
    }
    const asc = await listRecords(owner, project, table.id, {
      sort: "score",
      direction: "asc",
      limit: 10,
    });
    expect(asc.records.map((record) => record.data.score)).toEqual([1, 2, 3]);
    const desc = await listRecords(owner, project, table.id, {
      sort: "score",
      direction: "desc",
      limit: 10,
    });
    expect(desc.records.map((record) => record.data.score)).toEqual([3, 2, 1]);

    // Tri whitelisté : pas d'injection SQL possible.
    await expect(
      listRecords(owner, project, table.id, { sort: "score; DROP TABLE scores" }),
    ).rejects.toMatchObject({ code: "invalid" });

    const ids = asc.records.slice(0, 2).map((record) => record.id);
    const bulk = await deleteRecords(owner, project, table.id, ids);
    expect(bulk.deleted).toBe(2);
    expect(bulk.errors).toEqual([]);
    expect((await listRecords(owner, project, table.id)).total).toBe(1);
  });
});
