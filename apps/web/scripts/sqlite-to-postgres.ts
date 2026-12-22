import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { closePool, getPool } from "../lib/postgres";
import {
  convertSqliteValue,
  quoteIdent,
  topologicalOrder,
} from "../lib/postgres-migrate";

/**
 * Migration des données SQLite (développement) → PostgreSQL (production).
 * - une seule transaction côté PostgreSQL ;
 * - ordre d'insertion respectant les clés étrangères ;
 * - conversion JSONB / booléens / timestamps ;
 * - idempotent (ON CONFLICT) : relançable sans doublon.
 *
 * Usage :
 *   pnpm --filter @spacecraft/web db:import-sqlite -- [--dry-run] [--replace]
 */

type PgColumn = { table: string; column: string; pgType: string };

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const replace = process.argv.includes("--replace");
  const sqliteArg = process.argv.find((arg) => arg.startsWith("--sqlite="));
  const sqlitePath = sqliteArg
    ? sqliteArg.slice("--sqlite=".length)
    : (process.env.SPACECRAFT_DB_PATH ??
      path.join(process.cwd(), "data", "spacecraft.db"));

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  const client = await getPool().connect();
  try {
    const sqliteTables = (
      sqlite
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        )
        .all() as Array<{ name: string }>
    ).map((row) => row.name);

    const pgColumns = new Map<string, PgColumn[]>();
    const columnsResult = await client.query<{
      table_name: string;
      column_name: string;
      data_type: string;
    }>(
      `SELECT table_name, column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public'
       ORDER BY table_name, ordinal_position`,
    );
    for (const row of columnsResult.rows) {
      const list = pgColumns.get(row.table_name) ?? [];
      list.push({
        table: row.table_name,
        column: row.column_name,
        pgType: row.data_type,
      });
      pgColumns.set(row.table_name, list);
    }

    const primaryKeys = new Map<string, string[]>();
    const pkResult = await client.query<{ table_name: string; column_name: string }>(
      `SELECT tc.table_name, kcu.column_name
       FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON kcu.constraint_name = tc.constraint_name
        AND kcu.table_schema = tc.table_schema
       WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public'`,
    );
    for (const row of pkResult.rows) {
      primaryKeys.set(row.table_name, [
        ...(primaryKeys.get(row.table_name) ?? []),
        row.column_name,
      ]);
    }

    const edgesResult = await client.query<{ child: string; parent: string }>(
      `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint c
       JOIN pg_class child ON child.oid = c.conrelid
       JOIN pg_class parent ON parent.oid = c.confrelid
       JOIN pg_namespace n ON n.oid = child.relnamespace
       WHERE c.contype = 'f' AND n.nspname = 'public'`,
    );
    const edges = edgesResult.rows.map(
      (row) => [row.child, row.parent] as [string, string],
    );

    const shared = sqliteTables.filter((table) => pgColumns.has(table));
    const skipped = sqliteTables.filter((table) => !pgColumns.has(table));
    if (skipped.length) {
      console.log(`Skipped (not in PostgreSQL schema): ${skipped.join(", ")}`);
    }
    const { order, cycles } = topologicalOrder(shared, edges);
    if (cycles.length) {
      console.warn(`Circular references: ${cycles.join(", ")}`);
    }

    if (!dryRun) await client.query("BEGIN");
    try {
      for (const table of order) {
        const rows = sqlite
          .prepare(`SELECT * FROM ${quoteIdent(table)}`)
          .all() as Array<Record<string, unknown>>;
        if (!rows.length) continue;

        const pgColumnList = pgColumns.get(table) ?? [];
        const sqliteColumns = new Set(
          (
            sqlite.prepare(`PRAGMA table_info(${quoteIdent(table)})`).all() as Array<{
              name: string;
            }>
          ).map((column) => column.name),
        );
        const columns = pgColumnList.filter((column) =>
          sqliteColumns.has(column.column),
        );
        if (!columns.length) {
          console.log(`  ${table}: no shared column, skipped`);
          continue;
        }
        const keys = primaryKeys.get(table) ?? [];
        const canUpsert = keys.every((key) =>
          columns.some((column) => column.column === key),
        );

        let inserted = 0;
        for (let start = 0; start < rows.length; start += 200) {
          const batch = rows.slice(start, start + 200);
          const values: unknown[] = [];
          const tuples = batch.map((row) => {
            const placeholders = columns.map((column) => {
              values.push(
                convertSqliteValue(row[column.column], column.pgType),
              );
              return `$${values.length}`;
            });
            return `(${placeholders.join(", ")})`;
          });
          const conflict = canUpsert
            ? replace
              ? `ON CONFLICT (${keys.map(quoteIdent).join(", ")}) DO UPDATE SET ${columns
                  .filter((column) => !keys.includes(column.column))
                  .map(
                    (column) =>
                      `${quoteIdent(column.column)} = EXCLUDED.${quoteIdent(column.column)}`,
                  )
                  .join(", ")}`
              : `ON CONFLICT (${keys.map(quoteIdent).join(", ")}) DO NOTHING`
            : "";
          const sql = `INSERT INTO ${quoteIdent(table)} (${columns
            .map((column) => quoteIdent(column.column))
            .join(", ")}) VALUES ${tuples.join(", ")} ${conflict}`;
          if (dryRun) {
            inserted += batch.length;
          } else {
            const result = await client.query(sql, values);
            inserted += result.rowCount ?? 0;
          }
        }
        console.log(
          `  ${table}: ${rows.length} row(s) read, ${inserted} ${dryRun ? "would be " : ""}written${canUpsert ? "" : " (no primary key - duplicates possible)"}`,
        );
      }
      if (!dryRun) {
        await client.query("COMMIT");
        console.log("SQLite → PostgreSQL data migration committed.");
      } else {
        console.log("Dry run: nothing written.");
      }
    } catch (error) {
      if (!dryRun) await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
    sqlite.close();
    await closePool();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
