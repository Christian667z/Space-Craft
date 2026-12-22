import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { closePool, getPool } from "../lib/postgres";
import {
  checksum,
  diffMigrations,
  migrationVersion,
  sortMigrationFiles,
  type MigrationFile,
} from "../lib/postgres-migrate";

/**
 * Applique les migrations PostgreSQL versionnées de db/migrations/postgres.
 * - verrou consultatif (un seul runner à la fois, même en serverless) ;
 * - une transaction par migration ;
 * - empreinte SHA-256 : une migration déjà appliquée et modifiée est refusée.
 *
 * Usage : pnpm --filter @spacecraft/web db:migrate
 */

const LOCK_KEY = "spacecraft:migrations";

function migrationsDir(): string {
  return (
    process.env.SPACECRAFT_MIGRATIONS_DIR ??
    path.join(process.cwd(), "..", "..", "db", "migrations", "postgres")
  );
}

async function main(): Promise<void> {
  const directory = migrationsDir();
  const files: MigrationFile[] = sortMigrationFiles(readdirSync(directory))
    .map((fileName) => {
      const version = migrationVersion(fileName);
      if (!version) return null;
      return {
        version,
        name: fileName,
        checksum: checksum(readFileSync(path.join(directory, fileName), "utf8")),
      };
    })
    .filter((file): file is MigrationFile => file !== null);

  if (!files.length) {
    console.log(`No migration found in ${directory}`);
    return;
  }

  const client = await getPool().connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext($1))", [LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    const appliedRows = await client.query<{ version: string; checksum: string }>(
      "SELECT version, checksum FROM schema_migrations",
    );
    const applied = Object.fromEntries(
      appliedRows.rows.map((row) => [row.version, row.checksum]),
    );
    const diff = diffMigrations(applied, files);

    if (diff.modified.length) {
      throw new Error(
        `Migration(s) already applied but modified on disk: ${diff.modified.join(", ")}. ` +
          "Create a new migration instead of editing an applied one.",
      );
    }
    if (diff.missing.length) {
      console.warn(
        `Warning: applied migration(s) missing from disk: ${diff.missing.join(", ")}`,
      );
    }
    if (!diff.pending.length) {
      console.log("Database is up to date.");
      return;
    }

    for (const version of diff.pending) {
      const file = files.find((candidate) => candidate.version === version);
      if (!file) continue;
      const sql = readFileSync(path.join(directory, file.name), "utf8");
      console.log(`Applying ${file.name}…`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
          [file.version, file.checksum],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      console.log(`  ✓ ${file.name}`);
    }
    console.log(`${diff.pending.length} migration(s) applied.`);
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtext($1))", [LOCK_KEY]);
    client.release();
    await closePool();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
