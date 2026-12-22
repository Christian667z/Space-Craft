import { canWriteProject, getProject, type StoredProject } from "./projects";
import { getDatabase } from "./db";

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
  default?: string;
  /** Pour type = reference : table cible et colonne affichée. */
  reference?: { tableId: string; column: string };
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

function validateColumns(
  columns: TableColumn[],
  projectId: string,
): TableColumn[] {
  if (!Array.isArray(columns) || columns.length === 0) {
    throw new StudioError("At least one column is required", "invalid");
  }
  const keys = new Set<string>();
  const clean: TableColumn[] = [];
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
      const target = getDatabase()
        .prepare("SELECT id FROM studio_tables WHERE id = ? AND project_id = ?")
        .get(reference.tableId, projectId);
      if (!target) {
        throw new StudioError(
          `Reference target for "${key}" does not exist in this project`,
          "invalid",
        );
      }
    }
    clean.push({
      key,
      label: String(column.label ?? key).slice(0, 80),
      type: column.type,
      required: Boolean(column.required),
      unique: Boolean(column.unique),
      default:
        column.default === undefined ? undefined : String(column.default),
      reference: column.type === "reference" ? column.reference : undefined,
    });
  }
  return clean;
}

export async function listTables(
  owner: string,
  projectId: string,
): Promise<StudioTable[]> {
  await requireProject(owner, projectId);
  const database = getDatabase();
  const rows = database
    .prepare(
      "SELECT * FROM studio_tables WHERE project_id = ? ORDER BY created_at ASC",
    )
    .all(projectId) as TableRow[];
  return rows.map((row) => {
    const count = database
      .prepare("SELECT COUNT(*) AS n FROM studio_records WHERE table_id = ?")
      .get(row.id) as { n: number };
    return rowToTable(row, Number(count.n));
  });
}

export async function getTable(
  owner: string,
  projectId: string,
  tableId: string,
): Promise<StudioTable> {
  await requireProject(owner, projectId);
  const row = getDatabase()
    .prepare("SELECT * FROM studio_tables WHERE id = ? AND project_id = ?")
    .get(tableId, projectId) as TableRow | undefined;
  if (!row) throw new StudioError("Table not found", "not_found");
  const count = getDatabase()
    .prepare("SELECT COUNT(*) AS n FROM studio_records WHERE table_id = ?")
    .get(tableId) as { n: number };
  return rowToTable(row, Number(count.n));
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
  const database = getDatabase();
  const exists = database
    .prepare("SELECT id FROM studio_tables WHERE project_id = ? AND lower(name) = lower(?)")
    .get(projectId, name);
  if (exists) throw new StudioError("A table with this name exists", "conflict");

  const columns = validateColumns(input.columns, projectId);
  const now = new Date().toISOString();
  const id = newId("tbl");
  database
    .prepare(
      "INSERT INTO studio_tables (id, project_id, name, columns, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(id, projectId, name, JSON.stringify(columns), now, now);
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
  const database = getDatabase();
  const name = patch.name?.trim() ?? table.name;
  if (!TABLE_NAME.test(name)) {
    throw new StudioError("Invalid table name", "invalid");
  }
  const nameExists = database
    .prepare(
      "SELECT id FROM studio_tables WHERE project_id = ? AND lower(name) = lower(?) AND id != ?",
    )
    .get(projectId, name, tableId);
  if (nameExists) throw new StudioError("A table with this name exists", "conflict");

  let columns = table.columns;
  if (patch.columns) {
    const next = validateColumns(patch.columns, projectId);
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

  database
    .prepare(
      "UPDATE studio_tables SET name = ?, columns = ?, updated_at = ? WHERE id = ?",
    )
    .run(name, JSON.stringify(columns), new Date().toISOString(), tableId);
  return getTable(owner, projectId, tableId);
}

export async function deleteTable(
  owner: string,
  projectId: string,
  tableId: string,
): Promise<void> {
  await requireWrite(owner, projectId);
  await getTable(owner, projectId, tableId);
  const database = getDatabase();

  // Bloque si une autre table référence celle-ci.
  const others = database
    .prepare("SELECT name, columns FROM studio_tables WHERE project_id = ? AND id != ?")
    .all(projectId, tableId) as Array<{ name: string; columns: string }>;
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

  database.prepare("DELETE FROM studio_records WHERE table_id = ?").run(tableId);
  database.prepare("DELETE FROM studio_tables WHERE id = ?").run(tableId);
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

function validateRecord(
  table: StudioTable,
  input: Record<string, unknown>,
  recordId?: string,
): Record<string, unknown> {
  const knownKeys = new Set(table.columns.map((column) => column.key));
  for (const key of Object.keys(input)) {
    if (!knownKeys.has(key)) {
      throw new StudioError(`Unknown field "${key}"`, "invalid");
    }
  }
  const database = getDatabase();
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
      // SQLite stocke les booléens JSON comme 1/0 : on compare dans le même format.
      const sqlValue =
        typeof value === "boolean"
          ? value
            ? 1
            : 0
          : (value as string | number);
      const duplicate = database
        .prepare(
          `SELECT id FROM studio_records
           WHERE table_id = ? AND json_extract(data, ?) = ? AND id != ?
           LIMIT 1`,
        )
        .get(table.id, `$."${column.key}"`, sqlValue, recordId ?? "");
      if (duplicate) {
        throw new StudioError(`"${column.label}" must be unique`, "conflict");
      }
    }
    if (column.type === "reference" && column.reference) {
      const target = database
        .prepare("SELECT id FROM studio_records WHERE id = ? AND table_id = ?")
        .get(String(value), column.reference.tableId);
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
  options: { search?: string; page?: number; limit?: number } = {},
): Promise<{ records: StudioRecord[]; total: number; page: number; limit: number }> {
  await requireProject(owner, projectId);
  await getTable(owner, projectId, tableId);
  const database = getDatabase();
  const limit = Math.min(100, Math.max(1, options.limit ?? 10));
  const page = Math.max(1, options.page ?? 1);
  const offset = (page - 1) * limit;
  const search = options.search?.trim();

  const where = search
    ? "WHERE table_id = ? AND data LIKE ?"
    : "WHERE table_id = ?";
  const params: (string | number)[] = search
    ? [tableId, `%${search}%`]
    : [tableId];

  const totalRow = database
    .prepare(`SELECT COUNT(*) AS n FROM studio_records ${where}`)
    .get(...params) as { n: number };
  const rows = database
    .prepare(
      `SELECT * FROM studio_records ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as RecordRow[];

  return {
    records: rows.map(rowToRecord),
    total: Number(totalRow.n),
    page,
    limit,
  };
}

export async function getRecord(
  owner: string,
  projectId: string,
  tableId: string,
  recordId: string,
): Promise<StudioRecord | undefined> {
  await requireProject(owner, projectId);
  const row = getDatabase()
    .prepare("SELECT * FROM studio_records WHERE id = ? AND table_id = ?")
    .get(recordId, tableId) as RecordRow | undefined;
  return row ? rowToRecord(row) : undefined;
}

export async function createRecord(
  owner: string,
  projectId: string,
  tableId: string,
  input: Record<string, unknown>,
): Promise<StudioRecord> {
  await requireWrite(owner, projectId);
  const table = await getTable(owner, projectId, tableId);
  const data = validateRecord(table, input);
  const now = new Date().toISOString();
  const id = newId("rec");
  getDatabase()
    .prepare(
      "INSERT INTO studio_records (id, table_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(id, tableId, JSON.stringify(data), now, now);
  const row = getDatabase()
    .prepare("SELECT * FROM studio_records WHERE id = ?")
    .get(id) as RecordRow;
  return rowToRecord(row);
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
  const existing = getDatabase()
    .prepare("SELECT * FROM studio_records WHERE id = ? AND table_id = ?")
    .get(recordId, tableId) as RecordRow | undefined;
  if (!existing) throw new StudioError("Record not found", "not_found");

  const current = rowToRecord(existing);
  const data = validateRecord(table, { ...current.data, ...input }, recordId);
  getDatabase()
    .prepare("UPDATE studio_records SET data = ?, updated_at = ? WHERE id = ?")
    .run(JSON.stringify(data), new Date().toISOString(), recordId);
  const row = getDatabase()
    .prepare("SELECT * FROM studio_records WHERE id = ?")
    .get(recordId) as RecordRow;
  return rowToRecord(row);
}

export async function deleteRecord(
  owner: string,
  projectId: string,
  tableId: string,
  recordId: string,
): Promise<boolean> {
  await requireWrite(owner, projectId);
  const result = getDatabase()
    .prepare("DELETE FROM studio_records WHERE id = ? AND table_id = ?")
    .run(recordId, tableId);
  return Number(result.changes) > 0;
}
