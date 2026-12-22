import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Base de données locale du dev (SQLite via node:sqlite).
 * En production : remplacer par PostgreSQL derrière les mêmes repositories.
 */
const DATA_DIR = path.join(process.cwd(), "data");
// Configurable pour les tests (base isolée) ; par défaut la base locale de dev.
const DB_FILE =
  process.env.SPACECRAFT_DB_PATH ?? path.join(DATA_DIR, "spacecraft.db");

const globalForDb = globalThis as unknown as {
  spacecraftDb?: DatabaseSync;
};

export function getDatabase(): DatabaseSync {
  if (globalForDb.spacecraftDb) return globalForDb.spacecraftDb;
  mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const database = new DatabaseSync(DB_FILE);
  database.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      name TEXT NOT NULL,
      document TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects(owner);

    CREATE TABLE IF NOT EXISTS published_sites (
      slug TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      owner TEXT NOT NULL,
      url TEXT NOT NULL,
      published_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS published_sites_owner_idx ON published_sites(owner);

    CREATE TABLE IF NOT EXISTS profiles (
      owner TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      creator TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      license TEXT NOT NULL DEFAULT 'commercial',
      status TEXT NOT NULL DEFAULT 'pending',
      thumbnail TEXT NOT NULL DEFAULT '',
      document TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS templates_status_idx ON templates(status);

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      template_id TEXT NOT NULL,
      price REAL NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS purchases_owner_idx ON purchases(owner);

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      status TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_ref TEXT,
      current_period_end TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS subscriptions_owner_idx ON subscriptions(owner);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      provider TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_ref TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS transactions_owner_idx ON transactions(owner);

    CREATE TABLE IF NOT EXISTS creator_earnings (
      id TEXT PRIMARY KEY,
      creator TEXT NOT NULL,
      purchase_id TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'available',
      payout_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS creator_earnings_creator_idx ON creator_earnings(creator);

    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      creator TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'requested',
      provider_ref TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS payouts_creator_idx ON payouts(creator);

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS organization_members (
      org_id TEXT NOT NULL,
      member TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL,
      PRIMARY KEY (org_id, member)
    );

    CREATE TABLE IF NOT EXISTS admin_roles (
      owner TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS favorites (
      owner TEXT NOT NULL,
      template_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (owner, template_id)
    );

    CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      created_at TEXT NOT NULL
    );

    -- Database Studio : tables logiques et enregistrements d'un projet.
    CREATE TABLE IF NOT EXISTS studio_tables (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      columns TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS studio_tables_project_idx ON studio_tables(project_id);

    CREATE TABLE IF NOT EXISTS studio_records (
      id TEXT PRIMARY KEY,
      table_id TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS studio_records_table_idx ON studio_records(table_id);

    -- Backend Studio : routes API du projet et journal d'exécution.
    CREATE TABLE IF NOT EXISTS backend_routes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      table_id TEXT,
      operation TEXT NOT NULL,
      auth_required INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS backend_routes_unique_idx
      ON backend_routes(project_id, method, path);

    CREATE TABLE IF NOT EXISTS backend_logs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS backend_logs_project_idx ON backend_logs(project_id);

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      hashed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_verification_tokens (
      token TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );
  `);
  // Migrations légères : ajout de colonnes si absentes.
  const projectColumns = database
    .prepare("PRAGMA table_info(projects)")
    .all() as Array<{ name: string }>;
  if (!projectColumns.some((column) => column.name === "org_id")) {
    database.exec("ALTER TABLE projects ADD COLUMN org_id TEXT");
  }
  if (!projectColumns.some((column) => column.name === "preview_html")) {
    database.exec("ALTER TABLE projects ADD COLUMN preview_html TEXT");
  }
  if (!projectColumns.some((column) => column.name === "preview_status")) {
    database.exec("ALTER TABLE projects ADD COLUMN preview_status TEXT");
  }
  if (!projectColumns.some((column) => column.name === "preview_at")) {
    database.exec("ALTER TABLE projects ADD COLUMN preview_at TEXT");
  }
  if (!projectColumns.some((column) => column.name === "preview_attempts")) {
    database.exec(
      "ALTER TABLE projects ADD COLUMN preview_attempts INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!projectColumns.some((column) => column.name === "preview_last_attempt_at")) {
    database.exec("ALTER TABLE projects ADD COLUMN preview_last_attempt_at TEXT");
  }
  // Migration prudente : une miniature héritée sans horodatage de génération ne
  // peut pas être prouvée à jour → elle est invalidée et régénérée proprement.
  database.exec(
    "UPDATE projects SET preview_html = NULL, preview_status = 'failed' WHERE preview_html IS NOT NULL AND preview_at IS NULL",
  );

  const userColumns = database
    .prepare("PRAGMA table_info(users)")
    .all() as Array<{ name: string }>;
  if (!userColumns.some((column) => column.name === "password_hash")) {
    database.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
  }
  if (!userColumns.some((column) => column.name === "email_verified_at")) {
    database.exec("ALTER TABLE users ADD COLUMN email_verified_at TEXT");
  }
  const resetColumns = database
    .prepare("PRAGMA table_info(password_reset_tokens)")
    .all() as Array<{ name: string }>;
  if (!resetColumns.some((column) => column.name === "hashed")) {
    database.exec(
      "ALTER TABLE password_reset_tokens ADD COLUMN hashed INTEGER NOT NULL DEFAULT 0",
    );
  }
  // Les anciens jetons en clair ne sont plus utilisables (stockage haché).
  database.exec(
    "UPDATE password_reset_tokens SET used_at = 'migrated' WHERE used_at IS NULL AND hashed = 0",
  );

  const profileColumns = database
    .prepare("PRAGMA table_info(profiles)")
    .all() as Array<{ name: string }>;
  const addProfileColumn = (name: string, definition: string) => {
    if (!profileColumns.some((column) => column.name === name)) {
      database.exec(`ALTER TABLE profiles ADD COLUMN ${name} ${definition}`);
    }
  };
  addProfileColumn("avatar_url", "TEXT");
  addProfileColumn("banner_url", "TEXT");
  addProfileColumn("handle", "TEXT");
  addProfileColumn("preferences", "TEXT");

  // Migration : résout les handles en double AVANT de créer l'index unique
  // (sinon la création échouerait sur une ancienne base).
  const duplicateHandles = database
    .prepare(
      `SELECT handle FROM profiles
       WHERE handle IS NOT NULL
       GROUP BY handle HAVING COUNT(*) > 1`,
    )
    .all() as Array<{ handle: string }>;
  for (const duplicate of duplicateHandles) {
    const rows = database
      .prepare(
        "SELECT owner FROM profiles WHERE handle = ? ORDER BY updated_at DESC",
      )
      .all(duplicate.handle) as Array<{ owner: string }>;
    // On garde le profil le plus récent, les autres devront choisir un handle.
    for (const row of rows.slice(1)) {
      database
        .prepare("UPDATE profiles SET handle = NULL WHERE owner = ?")
        .run(row.owner);
    }
  }

  // Un handle public = une seule personne (contrainte au niveau de la base).
  database.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_idx ON profiles(handle) WHERE handle IS NOT NULL",
  );

  const templateColumns = database
    .prepare("PRAGMA table_info(templates)")
    .all() as Array<{ name: string }>;
  if (!templateColumns.some((column) => column.name === "preview_html")) {
    database.exec("ALTER TABLE templates ADD COLUMN preview_html TEXT");
  }
  if (!templateColumns.some((column) => column.name === "tags")) {
    database.exec("ALTER TABLE templates ADD COLUMN tags TEXT");
  }
  if (!templateColumns.some((column) => column.name === "review_note")) {
    database.exec("ALTER TABLE templates ADD COLUMN review_note TEXT");
  }

  globalForDb.spacecraftDb = database;
  return database;
}
