import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Base isolée : jamais celle du développement.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-dbstudio-")),
  "test.db",
);

const { upsertProject } = await import("./projects");
const {
  createRecord,
  createTable,
  deleteTable,
  duplicateTable,
  exportRecords,
  importRecords,
  listMigrations,
  listRecords,
  listTables,
  previewImport,
  previewTableUpdate,
  rollbackMigration,
  runSql,
  updateTable,
} = await import("./studio-database");

const owner = "dbstudio@test.dev";

async function setupProject(id: string): Promise<void> {
  await upsertProject(owner, { id, name: `Project ${id}`, document: {} });
}

describe("Database Studio", () => {
  it("creates tables and validates records", async () => {
    await setupProject("prj_db_1");
    const table = await createTable(owner, "prj_db_1", {
      name: "Products",
      columns: [
        { key: "sku", label: "SKU", type: "text", required: true, unique: true },
        { key: "price", label: "Price", type: "number", required: true },
      ],
    });
    expect(table.recordCount).toBe(0);

    await createRecord(owner, "prj_db_1", table.id, { sku: "A-1", price: 10 });

    // unique
    await expect(
      createRecord(owner, "prj_db_1", table.id, { sku: "A-1", price: 12 }),
    ).rejects.toMatchObject({ code: "conflict" });
    // requis
    await expect(
      createRecord(owner, "prj_db_1", table.id, { sku: "A-2" }),
    ).rejects.toMatchObject({ code: "invalid" });
    // type
    await expect(
      createRecord(owner, "prj_db_1", table.id, { sku: "A-2", price: "abc" }),
    ).rejects.toMatchObject({ code: "invalid" });
    // champ inconnu
    await expect(
      createRecord(owner, "prj_db_1", table.id, { sku: "A-3", price: 1, hack: "x" }),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("paginates and searches records", async () => {
    await setupProject("prj_db_2");
    const table = await createTable(owner, "prj_db_2", {
      name: "Items",
      columns: [{ key: "name", label: "Name", type: "text" }],
    });
    for (let index = 0; index < 12; index++) {
      await createRecord(owner, "prj_db_2", table.id, {
        name: index === 3 ? "special-item" : `item-${index}`,
      });
    }
    const page1 = await listRecords(owner, "prj_db_2", table.id, { page: 1, limit: 10 });
    expect(page1.total).toBe(12);
    expect(page1.records).toHaveLength(10);
    const page2 = await listRecords(owner, "prj_db_2", table.id, { page: 2, limit: 10 });
    expect(page2.records).toHaveLength(2);
    const found = await listRecords(owner, "prj_db_2", table.id, { search: "special" });
    expect(found.total).toBe(1);
  });

  it("enforces project permissions", async () => {
    await setupProject("prj_db_3");
    await expect(
      createTable("stranger@test.dev", "prj_db_3", {
        name: "Nope",
        columns: [{ key: "a", label: "A", type: "text" }],
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    const table = await createTable(owner, "prj_db_3", {
      name: "Mine",
      columns: [{ key: "a", label: "A", type: "text" }],
    });
    await expect(
      listTables("stranger@test.dev", "prj_db_3"),
    ).rejects.toMatchObject({ code: "not_found" });
    expect((await listTables(owner, "prj_db_3")).some((item) => item.id === table.id)).toBe(true);
  });

  it("blocks deleting a referenced table and removing used columns", async () => {
    await setupProject("prj_db_4");
    const users = await createTable(owner, "prj_db_4", {
      name: "Users",
      columns: [{ key: "name", label: "Name", type: "text" }],
    });
    const orders = await createTable(owner, "prj_db_4", {
      name: "Orders",
      columns: [
        {
          key: "user",
          label: "User",
          type: "reference",
          reference: { tableId: users.id, column: "id" },
        },
      ],
    });
    await expect(deleteTable(owner, "prj_db_4", users.id)).rejects.toMatchObject({
      code: "conflict",
    });

    // Retirer une colonne utilisée par des enregistrements est interdit.
    await createRecord(owner, "prj_db_4", orders.id, {});
    await expect(
      updateTable(owner, "prj_db_4", orders.id, { columns: [] }),
    ).rejects.toBeTruthy();

    // Une fois la table référente supprimée, la cible peut l'être.
    await deleteTable(owner, "prj_db_4", orders.id);
    await deleteTable(owner, "prj_db_4", users.id);
    expect(await listTables(owner, "prj_db_4")).toHaveLength(0);
  });

  it("duplicates tables and round-trips CSV/JSON import-export", async () => {
    await setupProject("prj_db_5");
    const table = await createTable(owner, "prj_db_5", {
      name: "Catalog",
      columns: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "price", label: "Price", type: "number" },
      ],
    });
    await createRecord(owner, "prj_db_5", table.id, { name: "Griot", price: 700 });

    const exported = await exportRecords(owner, "prj_db_5", table.id, "csv");
    expect(exported.content.split("\n")[0]).toBe("name,price");
    expect(exported.content).toContain("Griot,700");

    const duplicated = await duplicateTable(owner, "prj_db_5", table.id, true);
    expect(duplicated.name).toBe("Catalog (copy)");
    expect(duplicated.recordCount).toBe(1);

    // import : une ligne valide, une invalide (prix non numérique)
    const imported = await importRecords(
      owner,
      "prj_db_5",
      table.id,
      "csv",
      "name,price\nPoul,800\nBad,abc\n",
    );
    expect(imported.imported).toBe(1);
    expect(imported.errors).toHaveLength(1);

    const jsonExport = await exportRecords(owner, "prj_db_5", table.id, "json");
    const parsed = JSON.parse(jsonExport.content) as Array<{ name: string }>;
    expect(parsed.map((item) => item.name)).toContain("Poul");
  });

  it("runs read-only SQL on an isolated copy", async () => {
    await setupProject("prj_db_6");
    const table = await createTable(owner, "prj_db_6", {
      name: "Sales",
      columns: [
        { key: "name", label: "Name", type: "text" },
        { key: "amount", label: "Amount", type: "number" },
      ],
    });
    await createRecord(owner, "prj_db_6", table.id, { name: "Griot", amount: 700 });
    await createRecord(owner, "prj_db_6", table.id, { name: "Poul", amount: 800 });

    const result = await runSql(
      owner,
      "prj_db_6",
      'SELECT name, amount FROM "Sales" ORDER BY amount DESC',
    );
    expect(result.rowCount).toBe(2);
    expect(result.rows[0].name).toBe("Poul");

    // Requêtes d'écriture refusées.
    await expect(
      runSql(owner, "prj_db_6", "DROP TABLE Sales"),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSql(owner, "prj_db_6", "DELETE FROM Sales"),
    ).rejects.toMatchObject({ code: "invalid" });
    // Une écriture cachée derrière un WITH est aussi refusée.
    await expect(
      runSql(owner, "prj_db_6", "WITH x AS (SELECT 1) DELETE FROM Sales"),
    ).rejects.toMatchObject({ code: "invalid" });

    // Les données de la plateforme ne sont pas accessibles (copie isolée).
    await expect(runSql(owner, "prj_db_6", "SELECT * FROM users")).rejects.toBeTruthy();
  });

  it("records migrations and rolls back the latest one", async () => {
    await setupProject("prj_db_7");
    const table = await createTable(owner, "prj_db_7", {
      name: "Rollbackable",
      columns: [{ key: "name", label: "Name", type: "text" }],
    });
    await updateTable(owner, "prj_db_7", table.id, {
      columns: [
        ...table.columns,
        { key: "extra", label: "Extra", type: "text" },
      ],
    });
    const migrations = await listMigrations(owner, "prj_db_7");
    const latest = migrations[0];
    expect(latest.action).toBe("update_columns");

    const restored = await rollbackMigration(owner, "prj_db_7", latest.id);
    expect(restored.columns.map((column) => column.key)).toEqual(["name"]);

    // Pas d'annulation deux fois.
    await expect(
      rollbackMigration(owner, "prj_db_7", latest.id),
    ).rejects.toBeTruthy();
  });

  it("previews an import with a suggested mapping and imports with remapping", async () => {
    await setupProject("prj_db_8");
    const table = await createTable(owner, "prj_db_8", {
      name: "Contacts",
      columns: [
        { key: "full_name", label: "Full name", type: "text", required: true },
        { key: "email", label: "Email", type: "text" },
      ],
    });

    const csv = "Name,Mail\nAda,ada@test.dev\nGrace,grace@test.dev\n";
    const preview = await previewImport(owner, "prj_db_8", table.id, "csv", csv);
    expect(preview.totalRows).toBe(2);
    expect(preview.headers).toEqual(["Name", "Mail"]);
    expect(preview.unknownHeaders).toEqual(["Name", "Mail"]);
    expect(preview.mapping).toEqual({ Name: null, Mail: null });
    expect(preview.missingRequired).toEqual(["full_name"]);

    // Mapping manuel : Name → full_name, Mail → email.
    const result = await importRecords(owner, "prj_db_8", table.id, "csv", csv, {
      mapping: { Name: "full_name", Mail: "email" },
    });
    expect(result.imported).toBe(2);
    expect(result.errors).toHaveLength(0);
    const page = await listRecords(owner, "prj_db_8", table.id, { limit: 10 });
    expect(page.records.map((record) => record.data.full_name).sort()).toEqual([
      "Ada",
      "Grace",
    ]);

    // Mapping partiel : la colonne requise manque → erreur par ligne.
    const partial = await importRecords(
      owner,
      "prj_db_8",
      table.id,
      "csv",
      "Mail\nx@test.dev\n",
      { mapping: { Mail: "email" } },
    );
    expect(partial.imported).toBe(0);
    expect(partial.errors[0]).toContain("required");
  });

  it("imports atomically (all or nothing) or partially", async () => {
    await setupProject("prj_db_10");
    const table = await createTable(owner, "prj_db_10", {
      name: "Atomic",
      columns: [
        { key: "name", label: "Name", type: "text", required: true },
        { key: "price", label: "Price", type: "number" },
      ],
    });
    const csv = "name,price\nGood,10\nBad,abc\n";

    // Mode atomique : la 2e ligne invalide annule tout.
    const atomic = await importRecords(owner, "prj_db_10", table.id, "csv", csv, {
      mode: "atomic",
    });
    expect(atomic.imported).toBe(0);
    expect(atomic.aborted).toBe(true);
    expect(atomic.errors[0]).toContain("Row 2");
    expect(
      await listRecords(owner, "prj_db_10", table.id, { limit: 10 }),
    ).toMatchObject({ total: 0 });

    // Mode partiel : la ligne valide est conservée avec un rapport.
    const partial = await importRecords(owner, "prj_db_10", table.id, "csv", csv, {
      mode: "partial",
    });
    expect(partial.imported).toBe(1);
    expect(partial.aborted).toBeUndefined();
    expect(partial.errors).toHaveLength(1);
    expect(
      await listRecords(owner, "prj_db_10", table.id, { limit: 10 }),
    ).toMatchObject({ total: 1 });
  });

  it("previews a schema migration before applying it", async () => {
    await setupProject("prj_db_9");
    const table = await createTable(owner, "prj_db_9", {
      name: "Notes",
      columns: [
        { key: "title", label: "Title", type: "text" },
        { key: "body", label: "Body", type: "text" },
      ],
    });
    await createRecord(owner, "prj_db_9", table.id, {
      title: "Hello",
      body: "World",
    });

    // Retirer une colonne utilisée = erreur bloquante.
    const blocked = await previewTableUpdate(owner, "prj_db_9", table.id, {
      columns: [{ key: "title", label: "Title", type: "text" }],
    });
    expect(blocked.errors.join(" ")).toContain("body");
    expect(blocked.removed.map((column) => column.key)).toEqual(["body"]);

    // Ajouter une colonne requise sans défaut = avertissement.
    const warned = await previewTableUpdate(owner, "prj_db_9", table.id, {
      columns: [
        ...table.columns,
        { key: "author", label: "Author", type: "text", required: true },
      ],
    });
    expect(warned.errors).toHaveLength(0);
    expect(warned.warnings.join(" ")).toContain("author");
    expect(warned.added.map((column) => column.key)).toEqual(["author"]);

    // Rien n'a été appliqué.
    const fresh = (await listTables(owner, "prj_db_9"))[0];
    expect(fresh.columns).toHaveLength(2);

    // Les métadonnées PK/index sont conservées.
    const updated = await updateTable(owner, "prj_db_9", table.id, {
      columns: table.columns.map((column) =>
        column.key === "title"
          ? { ...column, primaryKey: true, index: true }
          : column,
      ),
    });
    const title = updated.columns.find((column) => column.key === "title");
    expect(title?.primaryKey).toBe(true);
    expect(title?.index).toBe(true);
  });
});
