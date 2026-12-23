import { canWriteProject, getProject, type StoredProject } from "./projects";
import { getDb, type Db } from "./db";

/**
 * Database Studio : tables logiques et enregistrements d'un projet Space Craft.
 * Toutes les opérations vérifient l'accès au projet côté serveur.
 */

export class StudioError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "not_found"
      | "forbidden"
      | "invalid"
      | "conflict",
  ) {
    super(message);
    this.name = "StudioError";
  }
}

export type ColumnType =
  | "text"
  | "number"
  | "boolean"
  | "date"
  | "json"
  | "reference";

export type TableColumn = {
  key: string;
  label: string;
  type: ColumnType;
  required?: boolean;
  unique?: boolean;
  primaryKey?: boolean;
  /** Colonne indexée (accélère les recherches/tris sur ce champ). */
  index?: boolean;
  default?: string;
  /** Pour type = reference : table cible et colonne affichée. */
  reference?: { tableId: string; column: string };
};

export type StudioMigration = {
  id: string;
  tableId?: string;
  tableName?: string;
  action: string;
  createdAt: string;
  rolledBackAt?: string;
};

export type StudioTable = {
  id: string;
  projectId: string;
  name: string;
  columns: TableColumn[];
  recordCount: number;
  createdAt: string;
  updatedAt: string;
};

export type StudioRecord = {
  id: string;
  tableId: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

const COLUMN_KEY = /^[a-z][a-z0-9_]*$/;
const TABLE_NAME = /^[A-Za-z][A-Za-z0-9 _-]{1,49}$/;
const COLUMN_TYPES: ColumnType[] = [
  "text",
  "number",
  "boolean",
  "date",
  "json",
  "reference",
];

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

type TableRow = {
  id: string;
  project_id: string;
  name: string;
  columns: string;
  created_at: string;
  updated_at: string;
};

type RecordRow = {
  id: string;
  table_id: string;
  data: string;
  created_at: string;
  updated_at: string;
};

function rowToTable(row: TableRow, recordCount: number): StudioTable {
  return {
    id: row.id,
    projectId: row.project_id,
    name: row.name,
    columns: JSON.parse(row.columns) as TableColumn[],
    recordCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToRecord(row: RecordRow): StudioRecord {
  return {
    id: row.id,
    tableId: row.table_id,
    data: JSON.parse(row.data) as Record<string, unknown>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------- Contexte projet & permissions ----------

export async function requireProject(
  owner: string,
  projectId: string,
): Promise<StoredProject> {
  const project = await getProject(owner, projectId);
  if (!project) throw new StudioError("Project not found", "not_found");
  return project;
}

async function requireWrite(
  owner: string,
  projectId: string,
): Promise<StoredProject> {
  const project = await requireProject(owner, projectId);
  if (!(await canWriteProject(owner, project))) {
    throw new StudioError(
      "You do not have edit rights on this project",
      "forbidden",
    );
  }
  return project;
}

/** Réponse JSON d'erreur normalisée pour les routes API. */
export function studioErrorResponse(error: unknown): Response {
  if (error instanceof StudioError) {
    const status =
      error.code === "not_found"
        ? 404
        : error.code === "forbidden"
          ? 403
          : error.code === "conflict"
            ? 409
            : 400;
    return Response.json(
      { error: error.code, message: error.message },
      { status },
    );
  }
  throw error;
}

// ---------- Tables ----------

async function validateColumns(
  columns: TableColumn[],
  projectId: string,
): Promise<TableColumn[]> {
  if (!Array.isArray(columns) || columns.length === 0) {
    throw new StudioError("At least one column is required", "invalid");
  }
  const keys = new Set<string>();
  const clean: TableColumn[] = [];
  let primaryKeys = 0;
  for (const column of columns) {
    const key = String(column.key ?? "").trim();
    if (!COLUMN_KEY.test(key)) {
      throw new StudioError(
        `Invalid column key "${key}" (lowercase letters, digits, underscore)`,
        "invalid",
      );
    }
    if (keys.has(key)) {
      throw new StudioError(`Duplicate column "${key}"`, "invalid");
    }
    keys.add(key);
    if (!COLUMN_TYPES.includes(column.type)) {
      throw new StudioError(`Invalid type for "${key}"`, "invalid");
    }
    if (column.type === "reference") {
      const reference = column.reference;
      if (!reference?.tableId) {
        throw new StudioError(
          `Reference column "${key}" needs a target table`,
          "invalid",
        );
      }
      const db = await getDb();
      const target = await db.get<{ columns: string }>(
        "SELECT columns FROM studio_tables WHERE id = ? AND project_id = ?",
        [reference.tableId, projectId],
      );
      if (!target) {
        throw new StudioError(
          `Reference target for "${key}" does not exist in this project`,
          "invalid",
        );
      }
      // Une référence vers autre chose que l'identifiant d'enregistrement doit
      // viser une colonne unique (sinon la valeur ne désigne pas un enregistrement).
      const targetColumnKey = reference.column || "id";
      if (targetColumnKey !== "id") {
        const targetColumns = JSON.parse(target.columns) as TableColumn[];
        const targetColumn = targetColumns.find(
          (candidate) => candidate.key === targetColumnKey,
        );
        if (!targetColumn) {
          throw new StudioError(
            `Reference column "${key}" targets "${targetColumnKey}", which does not exist on the target table`,
            "invalid",
          );
        }
        if (!targetColumn.unique && !targetColumn.primaryKey) {
          throw new StudioError(
            `Reference column "${key}" targets "${targetColumnKey}", which must be unique or a primary key`,
            "invalid",
          );
        }
      }
    }
    if (column.primaryKey) primaryKeys++;
    clean.push({
      key,
      label: String(column.label ?? key).slice(0, 80),
      type: column.type,
      required: Boolean(column.required),
      unique: Boolean(column.unique),
      primaryKey: Boolean(column.primaryKey),
      index: Boolean(column.index),
      default:
        column.default === undefined ? undefined : String(column.default),
      reference: column.type === "reference" ? column.reference : undefined,
    });
  }
  if (primaryKeys > 1) {
    throw new StudioError("Only one primary key column is allowed", "invalid");
  }
  return clean;
}

/** Enregistre une migration de schéma (historique + rollback). */
async function recordMigration(
  projectId: string,
  tableId: string | null,
  action: string,
  before: unknown,
  after: unknown,
): Promise<void> {
  const db = await getDb();
  await db.run(
    "INSERT INTO studio_migrations (id, project_id, table_id, action, before, after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [
      newId("mig"),
      projectId,
      tableId,
      action,
      before === undefined ? null : JSON.stringify(before),
      after === undefined ? null : JSON.stringify(after),
      new Date().toISOString(),
    ],
  );
}

export async function listMigrations(
  owner: string,
  projectId: string,
): Promise<StudioMigration[]> {
  await requireProject(owner, projectId);
  const db = await getDb();
  const rows = await db.all<{
    id: string;
    table_id: string | null;
    action: string;
    created_at: string;
    rolled_back_at: string | null;
    table_name: string | null;
  }>(
    `SELECT m.*, t.name AS table_name FROM studio_migrations m
     LEFT JOIN studio_tables t ON t.id = m.table_id
     WHERE m.project_id = ? ORDER BY m.created_at DESC`,
    [projectId],
  );
  return rows.map((row) => ({
    id: row.id,
    tableId: row.table_id ?? undefined,
    tableName: row.table_name ?? undefined,
    action: row.action,
    createdAt: row.created_at,
    rolledBackAt: row.rolled_back_at ?? undefined,
  }));
}

/**
 * Annule la dernière migration de schéma d'une table (restaure les colonnes
 * précédentes). Refusé si des données utilisent une colonne qui disparaîtrait.
 */
export async function rollbackMigration(
  owner: string,
  projectId: string,
  migrationId: string,
): Promise<StudioTable> {
  await requireWrite(owner, projectId);
  const database = await getDb();
  const row = await database.get<{
    id: string;
    table_id: string | null;
    action: string;
    before: string | null;
    rolled_back_at: string | null;
    created_at: string;
  }>(
    "SELECT * FROM studio_migrations WHERE id = ? AND project_id = ?",
    [migrationId, projectId],
  );
  if (!row || row.rolled_back_at || !row.table_id || row.before === null) {
    throw new StudioError("Migration cannot be rolled back", "invalid");
  }
  // Seule la plus récente migration active de la table est annulable.
  const latest = await database.get<{ id: string }>(
    `SELECT id FROM studio_migrations
     WHERE project_id = ? AND table_id = ? AND rolled_back_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [projectId, row.table_id],
  );
  if (latest?.id !== row.id) {
    throw new StudioError("Only the latest migration can be rolled back", "conflict");
  }

  const before = JSON.parse(row.before) as TableColumn[];
  const table = await getTable(owner, projectId, row.table_id);
  const beforeKeys = new Set(before.map((column) => column.key));
  const removed = table.columns.filter((column) => !beforeKeys.has(column.key));

  // Refuse si des enregistrements contiennent des valeurs dans une colonne retirée.
  for (const column of removed) {
    const used = await database.get(
      `SELECT id FROM studio_records WHERE table_id = ? AND ${database.jsonExtract("data", column.key)} IS NOT NULL LIMIT 1`,
      [table.id],
    );
    if (used) {
      throw new StudioError(
        `Column "${column.key}" contains data - rollback would lose it`,
        "conflict",
      );
    }
  }

  await database.run(
    "UPDATE studio_tables SET columns = ?, updated_at = ? WHERE id = ?",
    [JSON.stringify(before), new Date().toISOString(), table.id],
  );
  await database.run(
    "UPDATE studio_migrations SET rolled_back_at = ? WHERE id = ?",
    [new Date().toISOString(), migrationId],
  );
  return getTable(owner, projectId, table.id);
}

// ---------- Console SQL (isolée, lecture seule) ----------

export type SqlResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs: number;
};

const SQL_TYPE_MAP: Record<ColumnType, string> = {
  text: "TEXT",
  number: "REAL",
  boolean: "INTEGER",
  date: "TEXT",
  json: "TEXT",
  reference: "TEXT",
};

const SQL_WORKER_SOURCE = String.raw`
const { parentPort, workerData } = require("node:worker_threads");
const { DatabaseSync } = require("node:sqlite");
try {
  const memory = new DatabaseSync(":memory:");
  for (const table of workerData.tables) {
    const quoted = table.name.replace(/"/g, '""');
    const definition = [
      "row_id TEXT PRIMARY KEY",
      ...table.columns.map((column) => '"' + column.key.replace(/"/g, '""') + '" ' + column.sqlType),
    ].join(", ");
    memory.exec('CREATE TABLE "' + quoted + '" (' + definition + ")");
    if (table.records.length) {
      const insert = memory.prepare(
        'INSERT INTO "' + quoted + '" (row_id, ' +
          table.columns.map((column) => '"' + column.key + '"').join(", ") +
          ") VALUES (?" + table.columns.map(() => ", ?").join("") + ")",
      );
      for (const record of table.records) insert.run(record.id, ...record.values);
    }
  }
  const started = Date.now();
  const rows = memory.prepare(workerData.sql).all();
  const durationMs = Date.now() - started;
  memory.close();
  parentPort.postMessage({ ok: true, rows, durationMs });
} catch (error) {
  parentPort.postMessage({
    ok: false,
    error: String(error && error.message ? error.message : error),
  });
}
`;

/**
 * Exécute une requête SELECT sur une COPIE EN MÉMOIRE des tables du projet,
 * dans un worker isolé :
 * - impossible d'accéder aux données de la plateforme ou d'un autre projet ;
 * - seules les requêtes en lecture sont acceptées (SELECT/WITH + mots-clés
 *   d'écriture refusés) ;
 * - LIMIT par défaut, timeout strict et limites mémoire du worker.
 */
export async function runSql(
  owner: string,
  projectId: string,
  sql: string,
): Promise<SqlResult> {
  await requireProject(owner, projectId);
  const query = sql.trim();
  if (!query) throw new StudioError("Query is empty", "invalid");
  if (query.length > 5000) throw new StudioError("Query is too long", "invalid");
  if (!/^(select|with)\b/i.test(query)) {
    throw new StudioError("Only read-only SELECT queries are allowed", "invalid");
  }
  if (query.replace(/;\s*$/, "").includes(";")) {
    throw new StudioError("Only one statement is allowed", "invalid");
  }
  // Défense en profondeur : même un WITH ne peut pas cacher une écriture.
  const withoutStrings = query
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""');
  if (
    /\b(insert|update|delete|drop|alter|create|replace|attach|detach|vacuum|reindex|pragma)\b/i.test(
      withoutStrings,
    )
  ) {
    throw new StudioError("Only read-only SELECT queries are allowed", "invalid");
  }

  const db = await getDb();
  const tables = await db.all<{ id: string; name: string; columns: string }>(
    "SELECT id, name, columns FROM studio_tables WHERE project_id = ?",
    [projectId],
  );

  const payload: Array<{
    name: string;
    columns: Array<{ key: string; sqlType: string }>;
    records: Array<{ id: string; values: Array<string | number | null> }>;
  }> = [];
  for (const table of tables) {
    const columns = JSON.parse(table.columns) as TableColumn[];
    const records = await db.all<{ id: string; data: string }>(
      "SELECT id, data FROM studio_records WHERE table_id = ?",
      [table.id],
    );
    payload.push({
      name: table.name,
      columns: columns.map((column) => ({
        key: column.key,
        sqlType: SQL_TYPE_MAP[column.type] ?? "TEXT",
      })),
      records: records.map((record) => {
        const data = JSON.parse(record.data) as Record<string, unknown>;
        return {
          id: record.id,
          values: columns.map((column) => {
            const value = data[column.key];
            if (value === undefined || value === null) return null;
            if (typeof value === "object") return JSON.stringify(value);
            if (typeof value === "boolean") return value ? 1 : 0;
            return value as string | number;
          }),
        };
      }),
    });
  }

  const guarded = /\blimit\b/i.test(query)
    ? query.replace(/;\s*$/, "")
    : `${query.replace(/;\s*$/, "")} LIMIT 500`;

  const { Worker } = await import("node:worker_threads");
  const result = await new Promise<{
    ok: boolean;
    rows?: Record<string, unknown>[];
    durationMs?: number;
    error?: string;
  }>((resolve) => {
    let settled = false;
    const worker = new Worker(SQL_WORKER_SOURCE, {
      eval: true,
      workerData: { tables: payload, sql: guarded },
      resourceLimits: { maxOldGenerationSizeMb: 64 },
    });
    const finish = (value: {
      ok: boolean;
      rows?: Record<string, unknown>[];
      durationMs?: number;
      error?: string;
    }) => {
      if (settled) return;
      settled = true;
      clearTimeout(startupTimer);
      clearTimeout(executionTimer);
      void worker.terminate().catch(() => undefined);
      resolve(value);
    };
    // Le timeout de requête démarre quand le worker est prêt (le démarrage
    // du thread n'est pas imputé à la requête), avec un plafond de démarrage.
    let executionTimer: ReturnType<typeof setTimeout> | undefined;
    const startupTimer = setTimeout(
      () => finish({ ok: false, error: "Query worker did not start in time" }),
      30_000,
    );
    worker.on("online", () => {
      clearTimeout(startupTimer);
      executionTimer = setTimeout(
        () => finish({ ok: false, error: "Query timed out after 5000 ms" }),
        5000,
      );
    });
    worker.on("message", finish);
    worker.on("error", (error: Error) =>
      finish({ ok: false, error: error.message }),
    );
    worker.on("exit", (exitCode: number) => {
      if (!settled) finish({ ok: false, error: `Query worker exited (${exitCode})` });
    });
  });

  if (!result.ok) {
    throw new StudioError(result.error ?? "SQL error", "invalid");
  }
  const rows = result.rows ?? [];
  return {
    columns: rows.length ? Object.keys(rows[0]) : [],
    rows: rows.slice(0, 1000),
    rowCount: rows.length,
    durationMs: result.durationMs ?? 0,
  };
}

export async function listTables(
  owner: string,
  projectId: string,
): Promise<StudioTable[]> {
  await requireProject(owner, projectId);
  const database = await getDb();
  const rows = await database.all<TableRow>(
    "SELECT * FROM studio_tables WHERE project_id = ? ORDER BY created_at ASC",
    [projectId],
  );
  const result: StudioTable[] = [];
  for (const row of rows) {
    const count = await database.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM studio_records WHERE table_id = ?",
      [row.id],
    );
    result.push(rowToTable(row, Number(count?.n ?? 0)));
  }
  return result;
}

export async function getTable(
  owner: string,
  projectId: string,
  tableId: string,
): Promise<StudioTable> {
  await requireProject(owner, projectId);
  const db = await getDb();
  const row = await db.get<TableRow>(
    "SELECT * FROM studio_tables WHERE id = ? AND project_id = ?",
    [tableId, projectId],
  );
  if (!row) throw new StudioError("Table not found", "not_found");
  const count = await db.get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM studio_records WHERE table_id = ?",
    [tableId],
  );
  return rowToTable(row, Number(count?.n ?? 0));
}

export async function createTable(
  owner: string,
  projectId: string,
  input: { name: string; columns: TableColumn[] },
): Promise<StudioTable> {
  await requireWrite(owner, projectId);
  const name = String(input.name ?? "").trim();
  if (!TABLE_NAME.test(name)) {
    throw new StudioError(
      "Table name must be 2-50 characters (letters, digits, space, _ or -)",
      "invalid",
    );
  }
  const database = await getDb();
  const exists = await database.get(
    "SELECT id FROM studio_tables WHERE project_id = ? AND lower(name) = lower(?)",
    [projectId, name],
  );
  if (exists) throw new StudioError("A table with this name exists", "conflict");

  const columns = await validateColumns(input.columns, projectId);
  const now = new Date().toISOString();
  const id = newId("tbl");
  await database.run(
    "INSERT INTO studio_tables (id, project_id, name, columns, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    [id, projectId, name, JSON.stringify(columns), now, now],
  );
  await recordMigration(projectId, id, "create_table", undefined, columns);
  return getTable(owner, projectId, id);
}

export async function updateTable(
  owner: string,
  projectId: string,
  tableId: string,
  patch: { name?: string; columns?: TableColumn[] },
): Promise<StudioTable> {
  await requireWrite(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const database = await getDb();
  const name = patch.name?.trim() ?? table.name;
  if (!TABLE_NAME.test(name)) {
    throw new StudioError("Invalid table name", "invalid");
  }
  const nameExists = await database.get(
    "SELECT id FROM studio_tables WHERE project_id = ? AND lower(name) = lower(?) AND id != ?",
    [projectId, name, tableId],
  );
  if (nameExists) throw new StudioError("A table with this name exists", "conflict");

  let columns = table.columns;
  if (patch.columns) {
    const next = await validateColumns(patch.columns, projectId);
    const nextKeys = new Set(next.map((column) => column.key));
    const removed = table.columns.filter((column) => !nextKeys.has(column.key));
    if (removed.length && table.recordCount > 0) {
      throw new StudioError(
        `Cannot remove column(s) ${removed.map((c) => c.key).join(", ")} while records exist`,
        "conflict",
      );
    }
    columns = next;
  }

  await database.run(
    "UPDATE studio_tables SET name = ?, columns = ?, updated_at = ? WHERE id = ?",
    [name, JSON.stringify(columns), new Date().toISOString(), tableId],
  );
  await recordMigration(
    projectId,
    tableId,
    name !== table.name ? "rename_table" : "update_columns",
    table.columns,
    columns,
  );
  return getTable(owner, projectId, tableId);
}

/** Diff d'une modification de schéma, sans rien appliquer. */
export type MigrationPreview = {
  tableName: string;
  recordCount: number;
  added: TableColumn[];
  removed: TableColumn[];
  changed: Array<{ key: string; before: TableColumn; after: TableColumn }>;
  warnings: string[];
  errors: string[];
};

/**
 * Prévisualise une modification de table (colonnes, nom) : diff, données qui
 * seraient perdues ou invalidées, erreurs de validation. Rien n'est écrit.
 */
export async function previewTableUpdate(
  owner: string,
  projectId: string,
  tableId: string,
  patch: { name?: string; columns?: TableColumn[] },
): Promise<MigrationPreview> {
  await requireProject(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const database = await getDb();
  const warnings: string[] = [];
  const errors: string[] = [];

  const name = patch.name?.trim() ?? table.name;
  if (!TABLE_NAME.test(name)) {
    errors.push("Invalid table name");
  } else {
    const nameExists = await database.get(
      "SELECT id FROM studio_tables WHERE project_id = ? AND lower(name) = lower(?) AND id != ?",
      [projectId, name, tableId],
    );
    if (nameExists) errors.push("A table with this name exists");
  }

  let next: TableColumn[] = table.columns;
  if (patch.columns) {
    try {
      next = await validateColumns(patch.columns, projectId);
    } catch (error) {
      if (error instanceof StudioError) errors.push(error.message);
      else throw error;
    }
  }

  const beforeByKey = new Map(table.columns.map((column) => [column.key, column]));
  const afterByKey = new Map(next.map((column) => [column.key, column]));
  const added = next.filter((column) => !beforeByKey.has(column.key));
  const removed = table.columns.filter((column) => !afterByKey.has(column.key));
  const changed = next
    .filter((column) => beforeByKey.has(column.key))
    .map((column) => ({
      key: column.key,
      before: beforeByKey.get(column.key) as TableColumn,
      after: column,
    }))
    .filter(
      ({ before, after }) =>
        before.type !== after.type ||
        Boolean(before.required) !== Boolean(after.required) ||
        Boolean(before.unique) !== Boolean(after.unique) ||
        Boolean(before.primaryKey) !== Boolean(after.primaryKey) ||
        Boolean(before.index) !== Boolean(after.index) ||
        before.default !== after.default ||
        before.reference?.tableId !== after.reference?.tableId,
    );

  const countWithValue = async (key: string): Promise<number> => {
    const row = await database.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM studio_records WHERE table_id = ? AND ${database.jsonExtract("data", key)} IS NOT NULL`,
      [tableId],
    );
    return Number(row?.n ?? 0);
  };

  for (const column of removed) {
    const used = await countWithValue(column.key);
    if (used > 0) {
      errors.push(
        `Column "${column.key}" contains data in ${used} record(s) - removing it would lose data`,
      );
    }
  }
  for (const { key, before, after } of changed) {
    const used = await countWithValue(key);
    if (used === 0) continue;
    if (before.type !== after.type) {
      warnings.push(
        `Type of "${key}" changes (${before.type} → ${after.type}) - ${used} existing value(s) may become invalid`,
      );
    }
    if (!before.required && after.required) {
      warnings.push(
        `"${key}" becomes required - records without a value will fail validation on next edit`,
      );
    }
    if (!before.unique && after.unique) {
      warnings.push(
        `"${key}" becomes unique - existing duplicates are not removed automatically`,
      );
    }
    if (before.reference?.tableId !== after.reference?.tableId) {
      warnings.push(
        `"${key}" now references another table - existing references may point nowhere`,
      );
    }
  }
  for (const column of added) {
    if (column.required && column.default === undefined && table.recordCount > 0) {
      warnings.push(
        `"${column.key}" is required without a default - existing records will lack a value`,
      );
    }
  }

  return {
    tableName: name,
    recordCount: table.recordCount,
    added,
    removed,
    changed,
    warnings,
    errors,
  };
}

export async function deleteTable(
  owner: string,
  projectId: string,
  tableId: string,
): Promise<void> {
  await requireWrite(owner, projectId);
  await getTable(owner, projectId, tableId);
  const database = await getDb();

  // Bloque si une autre table référence celle-ci.
  const others = await database.all<{ name: string; columns: string }>(
    "SELECT name, columns FROM studio_tables WHERE project_id = ? AND id != ?",
    [projectId, tableId],
  );
  const referencing = others.filter((row) =>
    (JSON.parse(row.columns) as TableColumn[]).some(
      (column) => column.reference?.tableId === tableId,
    ),
  );
  if (referencing.length) {
    throw new StudioError(
      `Table referenced by: ${referencing.map((row) => row.name).join(", ")}`,
      "conflict",
    );
  }

  await database.run("DELETE FROM studio_records WHERE table_id = ?", [tableId]);
  await database.run("DELETE FROM studio_tables WHERE id = ?", [tableId]);
}

// ---------- Enregistrements ----------

function validateValue(
  column: TableColumn,
  raw: unknown,
): unknown {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  switch (column.type) {
    case "text":
      if (typeof raw !== "string") throw new StudioError(`"${column.key}" must be text`, "invalid");
      if (raw.length > 20_000) throw new StudioError(`"${column.key}" is too long`, "invalid");
      return raw;
    case "number": {
      const value = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isFinite(value)) throw new StudioError(`"${column.key}" must be a number`, "invalid");
      return value;
    }
    case "boolean":
      if (typeof raw === "boolean") return raw;
      if (raw === "true" || raw === "false") return raw === "true";
      throw new StudioError(`"${column.key}" must be true/false`, "invalid");
    case "date": {
      const value = String(raw);
      if (Number.isNaN(Date.parse(value))) throw new StudioError(`"${column.key}" must be a valid date`, "invalid");
      return value;
    }
    case "json":
      return raw;
    case "reference":
      if (typeof raw !== "string") throw new StudioError(`"${column.key}" must be a record id`, "invalid");
      return raw;
    default:
      return raw;
  }
}

async function validateRecord(
  table: StudioTable,
  input: Record<string, unknown>,
  recordId?: string,
  dbOverride?: Db,
): Promise<Record<string, unknown>> {
  const knownKeys = new Set(table.columns.map((column) => column.key));
  for (const key of Object.keys(input)) {
    if (!knownKeys.has(key)) {
      throw new StudioError(`Unknown field "${key}"`, "invalid");
    }
  }
  const database = dbOverride ?? (await getDb());
  const clean: Record<string, unknown> = {};

  for (const column of table.columns) {
    let value = validateValue(column, input[column.key]);
    if (value === undefined && column.default !== undefined) {
      value = validateValue(column, column.default);
    }
    if (value === undefined) {
      if (column.required) {
        throw new StudioError(`"${column.label}" is required`, "invalid");
      }
      continue;
    }
    if (column.unique) {
      const duplicate = await database.get(
        `SELECT id FROM studio_records
         WHERE table_id = ? AND ${database.jsonExtract("data", column.key)} = ? AND id != ?
         LIMIT 1`,
        [table.id, database.jsonParam(value), recordId ?? ""],
      );
      if (duplicate) {
        throw new StudioError(`"${column.label}" must be unique`, "conflict");
      }
    }
    if (column.type === "reference" && column.reference) {
      const { tableId: targetTableId, column: targetColumnKey } =
        column.reference;
      // FOR SHARE (PostgreSQL) empêche la cible d'être supprimée pendant la
      // validation ; SQLite sérialise les écritures sur une connexion.
      // "id" = identifiant interne de l'enregistrement, sinon valeur de la
      // colonne unique visée.
      const target =
        !targetColumnKey || targetColumnKey === "id"
          ? await database.get(
              `SELECT id FROM studio_records WHERE id = ? AND table_id = ?${database.forShare}`,
              [String(value), targetTableId],
            )
          : await database.get(
              `SELECT id FROM studio_records WHERE table_id = ? AND ${database.jsonExtract("data", targetColumnKey)} = ?${database.forShare}`,
              [targetTableId, database.jsonParam(value)],
            );
      if (!target) {
        throw new StudioError(`"${column.label}" references a missing record`, "invalid");
      }
    }
    clean[column.key] = value;
  }
  return clean;
}

export async function listRecords(
  owner: string,
  projectId: string,
  tableId: string,
  options: {
    search?: string;
    page?: number;
    limit?: number;
    /** Colonne de tri (clé de colonne, created_at ou updated_at). */
    sort?: string;
    direction?: "asc" | "desc";
  } = {},
): Promise<{ records: StudioRecord[]; total: number; page: number; limit: number }> {
  await requireProject(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const database = await getDb();
  const limit = Math.min(100, Math.max(1, options.limit ?? 10));
  const page = Math.max(1, options.page ?? 1);
  const offset = (page - 1) * limit;
  const search = options.search?.trim();

  // Tri whitelisté : jamais de SQL arbitraire depuis le client.
  let orderBy = "ORDER BY created_at DESC";
  const sort = options.sort?.trim();
  if (sort) {
    const direction = options.direction === "asc" ? "ASC" : "DESC";
    if (sort === "created_at" || sort === "updated_at") {
      orderBy = `ORDER BY ${sort} ${direction}`;
    } else if (table.columns.some((column) => column.key === sort)) {
      orderBy = `ORDER BY ${database.jsonExtract("data", sort)} ${direction}`;
    } else {
      throw new StudioError(`Unknown sort column "${sort}"`, "invalid");
    }
  }

  const where = search
    ? `WHERE table_id = ? AND ${database.textExpr("data")} LIKE ?`
    : "WHERE table_id = ?";
  const params: (string | number)[] = search
    ? [tableId, `%${search}%`]
    : [tableId];

  const totalRow = await database.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM studio_records ${where}`,
    params,
  );
  const rows = await database.all<RecordRow>(
    `SELECT * FROM studio_records ${where} ${orderBy} LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return {
    records: rows.map(rowToRecord),
    total: Number(totalRow?.n ?? 0),
    page,
    limit,
  };
}

/** Duplique une table (schéma identique, enregistrements optionnels). */
export async function duplicateTable(
  owner: string,
  projectId: string,
  tableId: string,
  includeRecords = false,
): Promise<StudioTable> {
  await requireWrite(owner, projectId);
  const source = await getTable(owner, projectId, tableId);
  const database = await getDb();

  let copyName = `${source.name} (copy)`;
  let suffix = 2;
  while (
    await database.get(
      "SELECT id FROM studio_tables WHERE project_id = ? AND lower(name) = lower(?)",
      [projectId, copyName],
    )
  ) {
    copyName = `${source.name} (copy ${suffix})`;
    suffix++;
  }

  const now = new Date().toISOString();
  const id = newId("tbl");
  await database.run(
    "INSERT INTO studio_tables (id, project_id, name, columns, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    [id, projectId, copyName, JSON.stringify(source.columns), now, now],
  );

  if (includeRecords) {
    const rows = await database.all<{ data: string }>(
      "SELECT data FROM studio_records WHERE table_id = ?",
      [tableId],
    );
    for (const row of rows) {
      await database.run(
        "INSERT INTO studio_records (id, table_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
        [newId("rec"), id, row.data, now, now],
      );
    }
  }
  return getTable(owner, projectId, id);
}

// ---------- Import / Export ----------

export type ImportResult = {
  imported: number;
  errors: string[];
  /** Import atomique annulé (tout ou rien) : rien n'a été écrit. */
  aborted?: boolean;
};

function csvEscape(value: unknown): string {
  if (value === undefined || value === null) return "";
  const raw =
    typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

export async function exportRecords(
  owner: string,
  projectId: string,
  tableId: string,
  format: "csv" | "json",
): Promise<{ filename: string; content: string; mimeType: string }> {
  await requireProject(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const db = await getDb();
  const rows = await db.all<RecordRow>(
    "SELECT * FROM studio_records WHERE table_id = ? ORDER BY created_at ASC",
    [tableId],
  );
  const records = rows.map(rowToRecord);

  if (format === "json") {
    return {
      filename: `${table.name.replace(/\s+/g, "-").toLowerCase()}.json`,
      content: JSON.stringify(
        records.map((record) => ({ id: record.id, ...record.data })),
        null,
        2,
      ),
      mimeType: "application/json",
    };
  }

  const header = table.columns.map((column) => csvEscape(column.key)).join(",");
  const lines = records.map((record) =>
    table.columns.map((column) => csvEscape(record.data[column.key])).join(","),
  );
  return {
    filename: `${table.name.replace(/\s+/g, "-").toLowerCase()}.csv`,
    content: [header, ...lines].join("\n"),
    mimeType: "text/csv",
  };
}

/** Parseur CSV simple (guillemets, virgules et retours à la ligne échappés). */
export function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < content.length; index++) {
    const char = content[index];
    if (quoted) {
      if (char === '"') {
        if (content[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && content[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((line) => line.some((cell) => cell.trim() !== ""));
}

export async function importRecords(
  owner: string,
  projectId: string,
  tableId: string,
  format: "csv" | "json",
  content: string,
  options: {
    mapping?: Record<string, string | null>;
    /** atomic = tout ou rien ; partial = lignes valides + rapport. */
    mode?: "atomic" | "partial";
  } = {},
): Promise<ImportResult> {
  await requireWrite(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const parsed = parseImportContent(format, content);
  if (parsed.errors.length) return { imported: 0, errors: parsed.errors };
  const mapping = options.mapping;
  const records: Record<string, unknown>[] = [];
  const errors: string[] = [];

  if (!mapping) {
    // Sans mapping : les en-têtes doivent correspondre exactement aux colonnes.
    const known = new Set(table.columns.map((column) => column.key));
    const unknown = parsed.headers.filter((key) => key && !known.has(key));
    if (unknown.length) {
      return {
        imported: 0,
        errors: [`Unknown columns: ${unknown.join(", ")}`],
      };
    }
  }

  parsed.rows.forEach((row, index) => {
    if (!mapping) {
      records.push(row);
      return;
    }
    const data: Record<string, unknown> = {};
    for (const [header, target] of Object.entries(mapping)) {
      if (!target) continue;
      const value = row[header];
      if (value === undefined || value === null || value === "") continue;
      data[target] = value;
    }
    if (Object.keys(data).length === 0) {
      errors.push(`Row ${index + 1}: nothing mapped`);
      return;
    }
    records.push(data);
  });

  if (options.mode === "atomic") {
    // Tout ou rien : chaque insertion partage la même transaction.
    const failures: string[] = [];
    try {
      const db = await getDb();
      await db.transaction(async (tx) => {
        for (let index = 0; index < records.length; index++) {
          try {
            await createRecord(owner, projectId, tableId, records[index], tx);
          } catch (error) {
            failures.push(
              `Row ${index + 1}: ${error instanceof Error ? error.message : "invalid"}`,
            );
            // Lève pour déclencher le ROLLBACK de tout l'import.
            throw new ImportAborted();
          }
        }
      });
    } catch (error) {
      if (!(error instanceof ImportAborted)) throw error;
      return {
        imported: 0,
        aborted: true,
        errors: [...errors, ...failures].slice(0, 20),
      };
    }
    return { imported: records.length, errors: errors.slice(0, 20) };
  }

  let imported = 0;
  for (let index = 0; index < records.length; index++) {
    try {
      await createRecord(owner, projectId, tableId, records[index]);
      imported++;
    } catch (error) {
      errors.push(
        `Row ${index + 1}: ${error instanceof Error ? error.message : "invalid"}`,
      );
    }
  }
  return { imported, errors: errors.slice(0, 20) };
}

/** Signal interne : annule la transaction d'un import atomique. */
class ImportAborted extends Error {
  constructor() {
    super("Import aborted");
    this.name = "ImportAborted";
  }
}

/** Parse un contenu d'import en en-têtes + lignes (sans écrire en base). */
function parseImportContent(
  format: "csv" | "json",
  content: string,
): { headers: string[]; rows: Record<string, unknown>[]; errors: string[] } {
  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return { headers: [], rows: [], errors: ["Invalid JSON"] };
    }
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" && parsed && "data" in parsed
        ? (parsed as { data: unknown }).data
        : null;
    if (!Array.isArray(list)) {
      return {
        headers: [],
        rows: [],
        errors: ["Expected a JSON array of objects"],
      };
    }
    const headers = new Set<string>();
    const rows: Record<string, unknown>[] = [];
    const errors: string[] = [];
    list.forEach((item, index) => {
      if (typeof item !== "object" || item === null || Array.isArray(item)) {
        errors.push(`Row ${index + 1}: not an object`);
        return;
      }
      const { id: _id, ...data } = item as Record<string, unknown>;
      for (const key of Object.keys(data)) headers.add(key);
      rows.push(data);
    });
    return { headers: [...headers], rows, errors };
  }

  const rows = parseCsv(content);
  if (rows.length < 2) {
    return { headers: [], rows: [], errors: ["CSV needs a header and rows"] };
  }
  const headers = rows[0].map((cell) => cell.trim());
  const data = rows.slice(1).map((cells) => {
    const row: Record<string, unknown> = {};
    headers.forEach((key, position) => {
      if (!key) return;
      const cell = cells[position];
      if (cell === undefined || cell.trim() === "") return;
      row[key] = cell.trim();
    });
    return row;
  });
  return { headers, rows: data, errors: [] };
}

export type ImportPreview = {
  format: "csv" | "json";
  headers: string[];
  /** Premières lignes (max 20) pour l'aperçu. */
  sample: Record<string, unknown>[];
  totalRows: number;
  /** En-tête source → colonne cible (null = ignoré). */
  mapping: Record<string, string | null>;
  unknownHeaders: string[];
  missingRequired: string[];
  errors: string[];
};

/** Aperçu d'un import avec mapping suggéré, sans écrire en base. */
export async function previewImport(
  owner: string,
  projectId: string,
  tableId: string,
  format: "csv" | "json",
  content: string,
): Promise<ImportPreview> {
  await requireProject(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const parsed = parseImportContent(format, content);
  if (parsed.errors.length) {
    return {
      format,
      headers: [],
      sample: [],
      totalRows: 0,
      mapping: {},
      unknownHeaders: [],
      missingRequired: [],
      errors: parsed.errors,
    };
  }
  const known = new Map(table.columns.map((column) => [column.key, column]));
  const mapping: Record<string, string | null> = {};
  const unknownHeaders: string[] = [];
  for (const header of parsed.headers) {
    if (known.has(header)) {
      mapping[header] = header;
    } else {
      mapping[header] = null;
      unknownHeaders.push(header);
    }
  }
  const mappedTargets = new Set(Object.values(mapping).filter(Boolean));
  const missingRequired = table.columns
    .filter(
      (column) =>
        column.required &&
        column.default === undefined &&
        !mappedTargets.has(column.key),
    )
    .map((column) => column.key);

  return {
    format,
    headers: parsed.headers,
    sample: parsed.rows.slice(0, 20),
    totalRows: parsed.rows.length,
    mapping,
    unknownHeaders,
    missingRequired,
    errors: [],
  };
}

export type IntegrityIssue = {
  tableId: string;
  tableName: string;
  column: string;
  recordId: string;
  kind: "missing-reference" | "duplicate-value" | "missing-required";
  message: string;
};

/**
 * Audit d'intégrité d'un projet : références cassées (toutes les relations),
 * doublons sur les colonnes uniques / clés primaires, champs requis manquants.
 * Lecture seule.
 */
export async function checkIntegrity(
  owner: string,
  projectId: string,
): Promise<{ issues: IntegrityIssue[]; tables: number; records: number }> {
  await requireProject(owner, projectId);
  const db = await getDb();
  const tables = await db.all<{ id: string; name: string; columns: string }>(
    "SELECT id, name, columns FROM studio_tables WHERE project_id = ? ORDER BY created_at ASC",
    [projectId],
  );
  const recordsByTable = new Map<string, Array<{ id: string; data: Record<string, unknown> }>>();
  for (const table of tables) {
    const rows = await db.all<{ id: string; data: string }>(
      "SELECT id, data FROM studio_records WHERE table_id = ?",
      [table.id],
    );
    recordsByTable.set(
      table.id,
      rows.map((row) => ({ id: row.id, data: JSON.parse(row.data) as Record<string, unknown> })),
    );
  }
  // Clés valides par colonne cible : "id" = identifiant d'enregistrement,
  // sinon valeur de la colonne unique visée.
  const referenceKey = (value: unknown): string =>
    typeof value === "object" && value !== null
      ? JSON.stringify(value)
      : String(value);
  const targetKeys = new Map<string, Set<string>>();
  const keysFor = (tableId: string, columnKey: string): Set<string> | undefined => {
    const cacheKey = `${tableId}:${columnKey}`;
    const cached = targetKeys.get(cacheKey);
    if (cached) return cached;
    const targetRecords = recordsByTable.get(tableId);
    if (!targetRecords) return undefined;
    const keys = new Set(
      targetRecords.map((record) =>
        columnKey === "id"
          ? record.id
          : referenceKey(record.data[columnKey]),
      ),
    );
    targetKeys.set(cacheKey, keys);
    return keys;
  };

  const issues: IntegrityIssue[] = [];
  let totalRecords = 0;
  for (const table of tables) {
    const columns = JSON.parse(table.columns) as TableColumn[];
    const records = recordsByTable.get(table.id) ?? [];
    totalRecords += records.length;

    for (const column of columns) {
      if (column.reference) {
        const columnKey = column.reference.column || "id";
        const validKeys = keysFor(column.reference.tableId, columnKey);
        for (const record of records) {
          const value = record.data[column.key];
          if (value === undefined || value === null || value === "") continue;
          if (!validKeys?.has(referenceKey(value))) {
            issues.push({
              tableId: table.id,
              tableName: table.name,
              column: column.key,
              recordId: record.id,
              kind: "missing-reference",
              message: `${table.name}.${column.key} points to a missing ${columnKey} (${String(value)})`,
            });
          }
        }
      }
      if (column.unique || column.primaryKey) {
        const seen = new Map<string, string>();
        for (const record of records) {
          const value = record.data[column.key];
          if (value === undefined || value === null || value === "") continue;
          const key = JSON.stringify(value);
          const previous = seen.get(key);
          if (previous) {
            issues.push({
              tableId: table.id,
              tableName: table.name,
              column: column.key,
              recordId: record.id,
              kind: "duplicate-value",
              message: `${table.name}.${column.key} has a duplicate value (also in ${previous})`,
            });
          } else {
            seen.set(key, record.id);
          }
        }
      }
      if (column.required) {
        for (const record of records) {
          const value = record.data[column.key];
          if (value === undefined || value === null || value === "") {
            issues.push({
              tableId: table.id,
              tableName: table.name,
              column: column.key,
              recordId: record.id,
              kind: "missing-required",
              message: `${table.name}.${column.key} is required but empty in ${record.id}`,
            });
          }
        }
      }
    }
  }
  return { issues, tables: tables.length, records: totalRecords };
}

export async function getRecord(
  owner: string,
  projectId: string,
  tableId: string,
  recordId: string,
): Promise<StudioRecord | undefined> {
  await requireProject(owner, projectId);
  const db = await getDb();
  const row = await db.get<RecordRow>(
    "SELECT * FROM studio_records WHERE id = ? AND table_id = ?",
    [recordId, tableId],
  );
  return row ? rowToRecord(row) : undefined;
}

export async function createRecord(
  owner: string,
  projectId: string,
  tableId: string,
  input: Record<string, unknown>,
  dbOverride?: Db,
): Promise<StudioRecord> {
  await requireWrite(owner, projectId);
  const table = await getTable(owner, projectId, tableId);

  const execute = async (db: Db): Promise<StudioRecord> => {
    const data = await validateRecord(table, input, undefined, db);
    const now = new Date().toISOString();
    const id = newId("rec");
    await db.run(
      "INSERT INTO studio_records (id, table_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [id, tableId, JSON.stringify(data), now, now],
    );
    const row = await db.get<RecordRow>(
      "SELECT * FROM studio_records WHERE id = ?",
      [id],
    );
    if (!row) throw new StudioError("Record not found after insert", "not_found");
    return rowToRecord(row);
  };

  // Dans une transaction d'import : on rejoint la transaction existante.
  if (dbOverride) return execute(dbOverride);
  const db = await getDb();
  return db.transaction(execute);
}

export async function updateRecord(
  owner: string,
  projectId: string,
  tableId: string,
  recordId: string,
  input: Record<string, unknown>,
): Promise<StudioRecord> {
  await requireWrite(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const existing = await tx.get<RecordRow>(
      `SELECT * FROM studio_records WHERE id = ? AND table_id = ?${tx.forUpdate}`,
      [recordId, tableId],
    );
    if (!existing) throw new StudioError("Record not found", "not_found");

    const current = rowToRecord(existing);
    const data = await validateRecord(
      table,
      { ...current.data, ...input },
      recordId,
      tx,
    );
    await tx.run(
      "UPDATE studio_records SET data = ?, updated_at = ? WHERE id = ?",
      [JSON.stringify(data), new Date().toISOString(), recordId],
    );
    const row = await tx.get<RecordRow>(
      "SELECT * FROM studio_records WHERE id = ?",
      [recordId],
    );
    if (!row) throw new StudioError("Record not found", "not_found");
    return rowToRecord(row);
  });
}

export async function deleteRecord(
  owner: string,
  projectId: string,
  tableId: string,
  recordId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const db = await getDb();
  return db.transaction(async (tx) => {
    // Verrou pessimiste sur la ligne cible (PostgreSQL) : deux suppressions
    // simultanées sont sérialisées.
    const target = await tx.get(
      `SELECT id FROM studio_records WHERE id = ? AND table_id = ?${tx.forUpdate}`,
      [recordId, tableId],
    );
    if (!target) return false;

    // Intégrité référentielle : refuse de supprimer un enregistrement encore
    // référencé par une autre table (ou par lui-même via une relation).
    const tables = await tx.all<{ id: string; name: string; columns: string }>(
      "SELECT id, name, columns FROM studio_tables WHERE project_id = ?",
      [projectId],
    );
    const stored = await tx.get<{ data: string }>(
      "SELECT data FROM studio_records WHERE id = ?",
      [recordId],
    );
    const deletedData = stored
      ? (JSON.parse(stored.data) as Record<string, unknown>)
      : {};
    const references: string[] = [];
    for (const row of tables) {
      const columns = JSON.parse(row.columns) as TableColumn[];
      for (const column of columns) {
        if (column.reference?.tableId !== tableId) continue;
        // "id" = identifiant d'enregistrement, sinon on compare à la valeur
        // de la colonne unique visée dans l'enregistrement supprimé.
        const targetColumn = column.reference.column || "id";
        const compared =
          targetColumn === "id" ? recordId : deletedData[targetColumn];
        if (compared === undefined || compared === null || compared === "") {
          continue;
        }
        const referencing = await tx.get(
          `SELECT id FROM studio_records
           WHERE table_id = ? AND ${tx.jsonExtract("data", column.key)} = ? AND id != ?
           LIMIT 1`,
          [row.id, tx.jsonParam(compared), recordId],
        );
        if (referencing) references.push(`${row.name}.${column.key}`);
      }
    }
    if (references.length) {
      throw new StudioError(
        `Record is referenced by ${references.join(", ")} - delete or update those records first`,
        "conflict",
      );
    }

    const result = await tx.run(
      "DELETE FROM studio_records WHERE id = ? AND table_id = ?",
      [recordId, tableId],
    );
    return result.changes > 0;
  });
}

/**
 * Suppression groupée : chaque enregistrement garde ses contrôles (références,
 * permissions) ; les échecs sont rapportés sans bloquer les autres.
 */
export async function deleteRecords(
  owner: string,
  projectId: string,
  tableId: string,
  ids: string[],
): Promise<{ deleted: number; errors: string[] }> {
  const unique = [...new Set(ids.map(String))].slice(0, 500);
  let deleted = 0;
  const errors: string[] = [];
  for (const id of unique) {
    try {
      if (await deleteRecord(owner, projectId, tableId, id)) deleted++;
    } catch (error) {
      errors.push(`${id}: ${error instanceof Error ? error.message : "failed"}`);
    }
  }
  return { deleted, errors: errors.slice(0, 20) };
}
