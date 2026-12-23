import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getPool, postgresUrl } from "./postgres";

/**
 * Couche d'accès aux données partagée.
 * - développement / tests : SQLite local (node:sqlite) ;
 * - production : PostgreSQL (DATABASE_URL) via `pg` ;
 * - tests PostgreSQL : PGlite (PostgreSQL réel compilé en WASM).
 *
 * Les repositories ne parlent que l'interface `Db` (asynchrone) : le même
 * code fonctionne sur les deux moteurs.
 */

export type DbRow = Record<string, unknown>;

export interface Db {
  readonly dialect: "sqlite" | "postgres";
  all<T = DbRow>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = DbRow>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  /** Expression portable pour lire un champ JSON (data->'key'). */
  jsonExtract(column: string, key: string): string;
  /** Valeur à lier pour comparer avec jsonExtract. */
  jsonParam(value: unknown): unknown;
  /** Colonne castée en texte (recherche LIKE sur un JSON). */
  textExpr(column: string): string;
  /** Suffixe SQL de verrouillage pessimiste (vide sur SQLite). */
  readonly forUpdate: string;
  readonly forShare: string;
}

type SqlValue = string | number | bigint | null | Uint8Array;

const DATA_DIR = path.join(process.cwd(), "data");
// Configurable pour les tests (base isolée) ; par défaut la base locale de dev.
const DB_FILE =
  process.env.SPACECRAFT_DB_PATH ?? path.join(DATA_DIR, "spacecraft.db");

const globalForDb = globalThis as unknown as {
  spacecraftDb?: DatabaseSync;
};

// ---------- Driver SQLite (développement & tests) ----------

class SqliteDb implements Db {
  readonly dialect = "sqlite" as const;
  readonly forUpdate = "";
  readonly forShare = "";
  /** Sérialise les transactions : une seule connexion SQLite partagée. */
  private transactionQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly database: DatabaseSync) {}

  async all<T = DbRow>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.database
      .prepare(sql)
      .all(...(params as SqlValue[])) as T[];
  }

  async get<T = DbRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | undefined> {
    return this.database
      .prepare(sql)
      .get(...(params as SqlValue[])) as T | undefined;
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const result = this.database
      .prepare(sql)
      .run(...(params as SqlValue[]));
    return { changes: Number(result.changes) };
  }

  async exec(sql: string): Promise<void> {
    this.database.exec(sql);
  }

  async transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    const execute = async (): Promise<T> => {
      this.database.exec("BEGIN");
      try {
        const result = await fn(this);
        this.database.exec("COMMIT");
        return result;
      } catch (error) {
        this.database.exec("ROLLBACK");
        throw error;
      }
    };
    const next = this.transactionQueue.then(execute, execute);
    this.transactionQueue = next.catch(() => undefined);
    return next;
  }

  jsonExtract(column: string, key: string): string {
    return `json_extract(${column}, '$."${key.replace(/"/g, '\\"')}"')`;
  }

  jsonParam(value: unknown): unknown {
    return typeof value === "boolean" ? (value ? 1 : 0) : value;
  }

  textExpr(column: string): string {
    return column;
  }
}

function createSqliteDatabase(): DatabaseSync {
  if (globalForDb.spacecraftDb) return globalForDb.spacecraftDb;
  mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const database = new DatabaseSync(DB_FILE);
  initializeSqlite(database);
  globalForDb.spacecraftDb = database;
  return database;
}

function initializeSqlite(database: DatabaseSync): void {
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

    -- Variables d'environnement des projets (valeurs chiffrées).
    CREATE TABLE IF NOT EXISTS project_env_vars (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      environment TEXT NOT NULL DEFAULT 'development',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS project_env_vars_unique_idx
      ON project_env_vars(project_id, key, environment);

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

    -- Historique des migrations de schéma du Database Studio.
    CREATE TABLE IF NOT EXISTS studio_migrations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      table_id TEXT,
      action TEXT NOT NULL,
      before TEXT,
      after TEXT,
      created_at TEXT NOT NULL,
      rolled_back_at TEXT
    );
    CREATE INDEX IF NOT EXISTS studio_migrations_project_idx
      ON studio_migrations(project_id);

    -- Backend Studio : routes API du projet et journal d'exécution.
    CREATE TABLE IF NOT EXISTS backend_routes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      table_id TEXT,
      operation TEXT NOT NULL,
      auth_required INTEGER NOT NULL DEFAULT 0,
      access TEXT NOT NULL DEFAULT 'public',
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

    -- Backend Studio avancé : fonctions exécutées en sandbox.
    CREATE TABLE IF NOT EXISTS backend_functions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      path TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'POST',
      code TEXT NOT NULL,
      timeout_ms INTEGER NOT NULL DEFAULT 2000,
      access TEXT NOT NULL DEFAULT 'public',
      required_role TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS backend_functions_unique_idx
      ON backend_functions(project_id, method, path);

    -- Authentication Builder : identités propres à l'application.
    CREATE TABLE IF NOT EXISTS app_users (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT,
      email_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_idx
      ON app_users(project_id, email);

    CREATE TABLE IF NOT EXISTS app_sessions (
      token_hash TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      app_user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS app_sessions_user_idx ON app_sessions(app_user_id);

    -- Jetons à usage unique des comptes applicatifs (vérification email, reset).
    CREATE TABLE IF NOT EXISTS app_auth_tokens (
      token_hash TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      app_user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS app_auth_tokens_user_idx
      ON app_auth_tokens(app_user_id);

    CREATE TABLE IF NOT EXISTS app_roles (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS app_roles_name_idx
      ON app_roles(project_id, name);

    CREATE TABLE IF NOT EXISTS app_user_roles (
      app_user_id TEXT NOT NULL,
      role_id TEXT NOT NULL,
      PRIMARY KEY (app_user_id, role_id)
    );

    -- Middleware appliqué aux endpoints à l'exécution.
    CREATE TABLE IF NOT EXISTS backend_middleware (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      config TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS backend_middleware_project_idx
      ON backend_middleware(project_id);

    -- Automation Studio : workflows déclenchables et historique d'exécution.
    CREATE TABLE IF NOT EXISTS automation_workflows (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      trigger_type TEXT NOT NULL DEFAULT 'manual',
      trigger_config TEXT NOT NULL DEFAULT '{}',
      conditions TEXT NOT NULL DEFAULT '[]',
      actions TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS automation_workflows_project_idx
      ON automation_workflows(project_id);

    CREATE TABLE IF NOT EXISTS automation_runs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      workflow_id TEXT NOT NULL,
      status TEXT NOT NULL,
      trigger TEXT NOT NULL DEFAULT '{}',
      logs TEXT NOT NULL DEFAULT '[]',
      error TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );
    CREATE INDEX IF NOT EXISTS automation_runs_workflow_idx
      ON automation_runs(workflow_id, started_at);

    -- Publication : déploiements versionnés (snapshot du design).
    CREATE TABLE IF NOT EXISTS deployments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      version INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      document TEXT NOT NULL,
      url TEXT NOT NULL,
      published_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS deployments_project_idx
      ON deployments(project_id, version);
    CREATE INDEX IF NOT EXISTS deployments_slug_idx
      ON deployments(slug, status);
    CREATE UNIQUE INDEX IF NOT EXISTS deployments_one_active_idx
      ON deployments(slug) WHERE status = 'published';

    -- Support : tickets des utilisateurs et réponses du staff.
    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      priority TEXT NOT NULL DEFAULT 'normal',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS support_tickets_owner_idx ON support_tickets(owner);
    CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets(status);

    CREATE TABLE IF NOT EXISTS support_messages (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL,
      author TEXT NOT NULL,
      body TEXT NOT NULL,
      is_staff INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS support_messages_ticket_idx
      ON support_messages(ticket_id);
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

  const backendColumns = database
    .prepare("PRAGMA table_info(backend_routes)")
    .all() as Array<{ name: string }>;
  if (!backendColumns.some((column) => column.name === "access")) {
    database.exec(
      "ALTER TABLE backend_routes ADD COLUMN access TEXT NOT NULL DEFAULT 'public'",
    );
  }
  if (!backendColumns.some((column) => column.name === "required_role")) {
    database.exec("ALTER TABLE backend_routes ADD COLUMN required_role TEXT");
  }

  const functionColumns = database
    .prepare("PRAGMA table_info(backend_functions)")
    .all() as Array<{ name: string }>;
  if (!functionColumns.some((column) => column.name === "access")) {
    database.exec(
      "ALTER TABLE backend_functions ADD COLUMN access TEXT NOT NULL DEFAULT 'public'",
    );
  }
  if (!functionColumns.some((column) => column.name === "required_role")) {
    database.exec("ALTER TABLE backend_functions ADD COLUMN required_role TEXT");
  }

  const appUserColumns = database
    .prepare("PRAGMA table_info(app_users)")
    .all() as Array<{ name: string }>;
  if (!appUserColumns.some((column) => column.name === "email_verified_at")) {
    database.exec("ALTER TABLE app_users ADD COLUMN email_verified_at TEXT");
  }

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
}

// ---------- Driver PostgreSQL (production & tests PGlite) ----------

export type SqlClient = {
  query: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: DbRow[]; rowCount?: number | null }>;
};

/** Pool capable de réserver une connexion pour une transaction. */
export type SqlPool = {
  connect: () => Promise<{
    query: SqlClient["query"];
    release: () => void;
  }>;
};

/**
 * Traduit les placeholders `?` en `$1, $2…` pour PostgreSQL, en ignorant
 * les ? situés dans des chaînes ou des commentaires SQL.
 */
export function translatePlaceholders(sql: string): string {
  let result = "";
  let index = 0;
  let counter = 0;
  let quote: "'" | '"' | null = null;
  while (index < sql.length) {
    const char = sql[index];
    const next = sql[index + 1];
    if (quote) {
      result += char;
      if (char === quote) {
        if (next === quote) {
          result += next;
          index += 2;
          continue;
        }
        quote = null;
      }
      index++;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      result += char;
      index++;
      continue;
    }
    if (char === "-" && next === "-") {
      const end = sql.indexOf("\n", index);
      const stop = end === -1 ? sql.length : end;
      result += sql.slice(index, stop);
      index = stop;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = sql.indexOf("*/", index + 2);
      const stop = end === -1 ? sql.length : end + 2;
      result += sql.slice(index, stop);
      index = stop;
      continue;
    }
    if (char === "?") {
      counter++;
      result += `$${counter}`;
      index++;
      continue;
    }
    result += char;
    index++;
  }
  return result;
}

export class PostgresDb implements Db {
  readonly dialect = "postgres" as const;
  readonly forUpdate = " FOR UPDATE";
  readonly forShare = " FOR SHARE";
  /**
   * Sérialise les transactions quand le driver n'a qu'une connexion
   * (PGlite en tests). Avec un pool, chaque transaction a sa connexion et
   * les verrous FOR UPDATE / FOR SHARE font le travail.
   */
  private transactionQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly client: SqlClient,
    private readonly pool?: SqlPool,
  ) {}

  private async query(sql: string, params: unknown[] = []) {
    const clean = params.map((value) => (value === undefined ? null : value));
    return this.client.query(translatePlaceholders(sql), clean);
  }

  async all<T = DbRow>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.query(sql, params);
    return result.rows as T[];
  }

  async get<T = DbRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | undefined> {
    const rows = await this.all<T>(sql, params);
    return rows[0];
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const result = await this.query(sql, params);
    return { changes: result.rowCount ?? 0 };
  }

  async exec(sql: string): Promise<void> {
    await this.client.query(sql);
  }

  async transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    // Sur un pool, la transaction doit tenir sur UNE seule connexion.
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query("BEGIN");
        const tx = new PostgresDb({ query: client.query });
        const result = await fn(tx);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
    // Connexion unique (PGlite) : sérialiser pour éviter l'entrelacement.
    const execute = async (): Promise<T> => {
      await this.client.query("BEGIN");
      try {
        const result = await fn(this);
        await this.client.query("COMMIT");
        return result;
      } catch (error) {
        await this.client.query("ROLLBACK");
        throw error;
      }
    };
    const next = this.transactionQueue.then(execute, execute);
    this.transactionQueue = next.catch(() => undefined);
    return next;
  }
  jsonExtract(column: string, key: string): string {
    return `(${column} -> '${key.replace(/'/g, "''")}')`;
  }

  jsonParam(value: unknown): unknown {
    return JSON.stringify(value);
  }

  textExpr(column: string): string {
    return `(${column})::text`;
  }
}

let cachedDb: Promise<Db> | undefined;

/** Base de données courante : SQLite en dev/tests, PostgreSQL en production. */
export function getDb(): Promise<Db> {
  cachedDb ??= createDb();
  return cachedDb;
}

async function createDb(): Promise<Db> {
  if (process.env.SPACECRAFT_TEST_DRIVER === "postgres") {
    return createPgliteDb();
  }
  if (postgresUrl()) {
    const pool = getPool();
    return new PostgresDb(
      { query: (sql, params) => pool.query(sql, params) },
      {
        connect: async () => {
          const client = await pool.connect();
          return {
            query: (sql, params) => client.query(sql, params),
            release: () => client.release(),
          };
        },
      },
    );
  }
  return new SqliteDb(createSqliteDatabase());
}

function migrationsDirectory(): string {
  let current = process.cwd();
  for (let depth = 0; depth < 6; depth++) {
    const candidate = path.join(current, "db", "migrations", "postgres");
    if (existsSync(candidate)) return candidate;
    current = path.dirname(current);
  }
  throw new Error("db/migrations/postgres not found from " + process.cwd());
}

/**
 * PostgreSQL réel en mémoire (WASM) pour rejouer la suite de tests sur le
 * driver PostgreSQL, sans serveur externe.
 */
async function createPgliteDb(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readdirSync, readFileSync } = await import("node:fs");
  const { sortMigrationFiles } = await import("./postgres-migrate");
  const pglite = await PGlite.create();
  const directory = migrationsDirectory();
  for (const file of sortMigrationFiles(readdirSync(directory))) {
    await pglite.exec(readFileSync(path.join(directory, file), "utf8"));
  }
  return new PostgresDb({
    query: async (sql, params) => {
      const result = await pglite.query(sql, params);
      // Même contrat que SQLite : JSON en texte (les repositories font
      // JSON.parse), dates en ISO.
      const rows = (result.rows as DbRow[]).map((row) => {
        const normalized: DbRow = {};
        for (const [key, value] of Object.entries(row)) {
          if (value instanceof Date) {
            normalized[key] = value.toISOString();
          } else if (Array.isArray(value)) {
            normalized[key] = JSON.stringify(value);
          } else if (value !== null && typeof value === "object") {
            normalized[key] = JSON.stringify(value);
          } else {
            normalized[key] = value;
          }
        }
        return normalized;
      });
      return {
        rows,
        rowCount:
          typeof result.affectedRows === "number"
            ? result.affectedRows
            : result.rows.length,
      };
    },
  });
}
