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
  listRecords,
  listTables,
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
});
