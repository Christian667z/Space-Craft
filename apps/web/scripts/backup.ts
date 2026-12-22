import { writeFileSync } from "node:fs";
import path from "node:path";
import { closePool, getPool } from "../lib/postgres";
import { quoteIdent } from "../lib/postgres-migrate";

/**
 * Sauvegarde logique complète de la base PostgreSQL en JSON
 * (toutes les tables du schéma public, sans dépendre de pg_dump).
 *
 * Usage : pnpm --filter @spacecraft/web db:backup [-- --out=fichier.json]
 */

async function main(): Promise<void> {
  const outArg = process.argv.find((arg) => arg.startsWith("--out="));
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const output = outArg
    ? outArg.slice("--out=".length)
    : path.join(process.cwd(), `backup-${stamp}.json`);

  const client = await getPool().connect();
  try {
    const tables = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    const data: Record<string, unknown[]> = {};
    for (const { tablename } of tables.rows) {
      const result = await client.query(
        `SELECT * FROM ${quoteIdent(tablename)}`,
      );
      data[tablename] = result.rows;
      console.log(`  ${tablename}: ${result.rowCount} row(s)`);
    }
    writeFileSync(
      output,
      JSON.stringify(
        {
          version: 1,
          createdAt: new Date().toISOString(),
          tables: data,
        },
        null,
        2,
      ),
    );
    console.log(`Backup written to ${output}`);
  } finally {
    client.release();
    await closePool();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
