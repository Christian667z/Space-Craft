import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { sortMigrationFiles } from "../lib/postgres-migrate";

/**
 * Régénère db/schema.postgres.sql à partir des migrations versionnées
 * (source de vérité). Ne jamais éditer schema.postgres.sql à la main.
 *
 * Usage : pnpm --filter @spacecraft/web db:export-schema
 */

function main(): void {
  const directory =
    process.env.SPACECRAFT_MIGRATIONS_DIR ??
    path.join(process.cwd(), "..", "..", "db", "migrations", "postgres");
  const output = path.join(process.cwd(), "..", "..", "db", "schema.postgres.sql");

  const parts = sortMigrationFiles(readdirSync(directory)).map(
    (file) =>
      `-- ----- ${file} -----\n${readFileSync(path.join(directory, file), "utf8").trim()}`,
  );
  const header = `-- ============================================================
-- Space Craft - schéma PostgreSQL complet (production)
-- FICHIER GÉNÉRÉ : ne pas éditer à la main.
-- Source : db/migrations/postgres/*.sql
-- Régénérer : pnpm --filter @spacecraft/web db:export-schema
-- Appliquer  : pnpm --filter @spacecraft/web db:migrate
-- ============================================================

`;
  writeFileSync(output, header + parts.join("\n\n") + "\n");
  console.log(`Schema written to ${output}`);
}

main();
