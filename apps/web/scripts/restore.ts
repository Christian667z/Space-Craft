import { readFileSync } from "node:fs";
import { closePool, getPool } from "../lib/postgres";
import { quoteIdent, topologicalOrder } from "../lib/postgres-migrate";

/**
 * Restaure une sauvegarde JSON produite par db:backup.
 * DESTRUCTIF : vide les tables sauvegardées puis les réinsère.
 *
 * Usage : pnpm --filter @spacecraft/web db:restore -- --in=backup.json --yes
 */

type Backup = {
  version: number;
  createdAt: string;
  tables: Record<string, Record<string, unknown>[]>;
};

async function foreignKeyEdges(
  client: { query: (sql: string) => Promise<{ rows: Array<{ child: string; parent: string }> }> },
): Promise<Array<[string, string]>> {
  const result = await client.query(`
    SELECT child.relname AS child, parent.relname AS parent
    FROM pg_constraint c
    JOIN pg_class child ON child.oid = c.conrelid
    JOIN pg_class parent ON parent.oid = c.confrelid
    JOIN pg_namespace n ON n.oid = child.relnamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'
  `);
  return result.rows.map((row) => [row.child, row.parent]);
}

async function main(): Promise<void> {
  const inArg = process.argv.find((arg) => arg.startsWith("--in="));
  const confirmed = process.argv.includes("--yes");
  if (!inArg) {
    throw new Error("Missing --in=backup.json");
  }
  if (!confirmed) {
    throw new Error(
      "Restore is destructive: re-run with --yes once you are sure.",
    );
  }
  const backup = JSON.parse(readFileSync(inArg.slice("--in=".length), "utf8")) as Backup;
  if (backup.version !== 1 || !backup.tables) {
    throw new Error("Unsupported backup format");
  }

  const client = await getPool().connect();
  try {
    const existing = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    const existingTables = new Set(existing.rows.map((row) => row.tablename));
    const tables = Object.keys(backup.tables).filter((table) =>
      existingTables.has(table),
    );
    const skipped = Object.keys(backup.tables).filter(
      (table) => !existingTables.has(table),
    );
    if (skipped.length) {
      console.warn(`Skipped tables missing in database: ${skipped.join(", ")}`);
    }
    if (!tables.length) throw new Error("Nothing to restore");

    const edges = await foreignKeyEdges(client);
    const { order, cycles } = topologicalOrder(tables, edges);
    if (cycles.length) {
      console.warn(
        `Circular references between ${cycles.join(", ")} - relying on CASCADE truncate.`,
      );
    }

    await client.query("BEGIN");
    try {
      await client.query(
        `TRUNCATE TABLE ${order.map(quoteIdent).join(", ")} RESTART IDENTITY CASCADE`,
      );
      for (const table of order) {
        const rows = backup.tables[table] ?? [];
        if (!rows.length) continue;
        const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
        let inserted = 0;
        for (let start = 0; start < rows.length; start += 100) {
          const batch = rows.slice(start, start + 100);
          const values: unknown[] = [];
          const tuples = batch.map((row) => {
            const placeholders = columns.map((column) => {
              values.push(row[column] === undefined ? null : row[column]);
              return `$${values.length}`;
            });
            return `(${placeholders.join(", ")})`;
          });
          const result = await client.query(
            `INSERT INTO ${quoteIdent(table)} (${columns
              .map(quoteIdent)
              .join(", ")}) VALUES ${tuples.join(", ")}`,
            values,
          );
          inserted += result.rowCount ?? 0;
        }
        console.log(`  ${table}: ${inserted} row(s)`);
      }
      await client.query("COMMIT");
      console.log(`Restored ${tables.length} table(s) from ${backup.createdAt}.`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
    await closePool();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
