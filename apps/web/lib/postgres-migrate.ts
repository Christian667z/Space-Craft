import { createHash } from "node:crypto";

/**
 * Helpers purs du système de migrations PostgreSQL : découverte,
 * empreintes, ordre, diff et conversion des valeurs SQLite → PostgreSQL.
 */

export type MigrationFile = { version: string; name: string; checksum: string };

export function checksum(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

/** "0001_platform.sql" → "0001_platform" (null si ce n'est pas un .sql). */
export function migrationVersion(fileName: string): string | null {
  if (!fileName.toLowerCase().endsWith(".sql")) return null;
  return fileName.slice(0, -4);
}

/** Filtre les .sql et les trie par numéro de version croissant. */
export function sortMigrationFiles(files: string[]): string[] {
  return files
    .filter((file) => migrationVersion(file) !== null)
    .sort((a, b) => {
      const left = Number(migrationVersion(a)?.split("_")[0] ?? 0);
      const right = Number(migrationVersion(b)?.split("_")[0] ?? 0);
      if (left !== right) return left - right;
      return a.localeCompare(b);
    });
}

export type MigrationDiff = {
  /** Migrations jamais appliquées. */
  pending: string[];
  /** Déjà appliquées mais dont le fichier a changé depuis (danger). */
  modified: string[];
  /** Appliquées en base mais dont le fichier n'existe plus. */
  missing: string[];
};

export function diffMigrations(
  applied: Record<string, string>,
  files: MigrationFile[],
): MigrationDiff {
  const pending: string[] = [];
  const modified: string[] = [];
  const onDisk = new Set(files.map((file) => file.version));
  for (const file of files) {
    const known = applied[file.version];
    if (known === undefined) pending.push(file.version);
    else if (known !== file.checksum) modified.push(file.version);
  }
  const missing = Object.keys(applied)
    .filter((version) => !onDisk.has(version))
    .sort();
  return { pending, modified, missing };
}

/** Identifiant SQL sûr ("Users" → "Users", 'a"b' → 'a"b' échappé). */
export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Ordre d'insertion respectant les clés étrangères (parents d'abord).
 * `edges` = [tableEnfant, tableParent]. En cas de cycle, les tables
 * restantes sont ajoutées à la fin (l'utilisateur devra désactiver les FK).
 */
export function topologicalOrder(
  tables: string[],
  edges: Array<[string, string]>,
): { order: string[]; cycles: string[] } {
  const nodes = new Set(tables);
  const parents = new Map<string, Set<string>>();
  for (const table of tables) parents.set(table, new Set());
  for (const [child, parent] of edges) {
    if (child === parent) continue;
    if (!nodes.has(child) || !nodes.has(parent)) continue;
    parents.get(child)?.add(parent);
  }
  const order: string[] = [];
  const done = new Set<string>();
  let remaining = [...tables];
  while (remaining.length) {
    const ready = remaining.filter((table) =>
      [...(parents.get(table) ?? [])].every((parent) => done.has(parent)),
    );
    if (!ready.length) break;
    for (const table of ready) {
      order.push(table);
      done.add(table);
    }
    remaining = remaining.filter((table) => !done.has(table));
  }
  const cycles = remaining.sort();
  return { order: [...order, ...cycles], cycles };
}

/**
 * Convertit une valeur lue dans SQLite vers le type attendu par PostgreSQL
 * (JSONB, booléens 0/1, timestamps texte, numériques…).
 */
export function convertSqliteValue(value: unknown, pgType: string): unknown {
  if (value === undefined || value === null) return null;
  const type = pgType.toLowerCase();
  if (type === "boolean") {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const text = String(value).trim().toLowerCase();
    if (["1", "true", "t", "yes", "on"].includes(text)) return true;
    if (["0", "false", "f", "no", "off", ""].includes(text)) return false;
    return Boolean(value);
  }
  if (type === "json" || type === "jsonb") {
    if (typeof value !== "string") return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  if (
    ["smallint", "integer", "bigint", "numeric", "real", "double precision"].includes(
      type,
    )
  ) {
    if (typeof value === "number") return value;
    const text = String(value).trim();
    if (text === "") return null;
    if (type === "bigint" && /^-?\d+$/.test(text)) return text;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : text;
  }
  if (type.startsWith("timestamp") || type === "date") {
    if (typeof value === "number") {
      const date = new Date(value < 1e12 ? value * 1000 : value);
      return date.toISOString();
    }
    if (typeof value === "string") {
      // SQLite : "2026-01-01 10:00:00" → ISO accepté par PostgreSQL.
      return value.includes("T") ? value : value.replace(" ", "T");
    }
    return value;
  }
  if (type === "bytea" && typeof value === "string") {
    return Buffer.from(value, "base64");
  }
  return value;
}
