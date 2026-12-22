import {
  Pool,
  types,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from "pg";

// Même contrat de données que SQLite pour les repositories :
// - JSON/JSONB restent des chaînes (JSON.parse côté code) ;
// - BIGINT (COUNT…) devient un number ;
// - les timestamps deviennent des chaînes ISO.
types.setTypeParser(114, (value) => value); // json
types.setTypeParser(3802, (value) => value); // jsonb
types.setTypeParser(20, (value) => Number(value)); // int8
types.setTypeParser(1184, (value) => new Date(value).toISOString()); // timestamptz
types.setTypeParser(1114, (value) => new Date(`${value}Z`).toISOString()); // timestamp

/**
 * Accès PostgreSQL de production (Neon / Supabase / RDS).
 * Le pool est créé paresseusement : l'application continue de fonctionner
 * sur SQLite tant que DATABASE_URL n'est pas défini.
 */

const globalForPg = globalThis as unknown as {
  spacecraftPg?: Pool;
};

export function postgresUrl(): string | undefined {
  const url = process.env.DATABASE_URL ?? process.env.SPACECRAFT_DATABASE_URL;
  return url?.trim() ? url.trim() : undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(postgresUrl());
}

export function getPool(): Pool {
  const connectionString = postgresUrl();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured - PostgreSQL is unavailable",
    );
  }
  if (!globalForPg.spacecraftPg) {
    globalForPg.spacecraftPg = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      // Bases managées : DATABASE_SSL=require active TLS.
      ssl:
        process.env.DATABASE_SSL === "require"
          ? { rejectUnauthorized: false }
          : undefined,
    });
    globalForPg.spacecraftPg.on("error", (error) => {
      console.error("[postgres] idle client error", error);
    });
  }
  return globalForPg.spacecraftPg;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Exécute `fn` dans une vraie transaction PostgreSQL :
 * COMMIT si tout réussit, ROLLBACK à la première erreur.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("[postgres] rollback failed", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (globalForPg.spacecraftPg) {
    await globalForPg.spacecraftPg.end();
    globalForPg.spacecraftPg = undefined;
  }
}

/** Vérifie la connexion et renvoie la version du serveur. */
export async function pingPostgres(): Promise<string> {
  const result = await query<{ version: string }>("SELECT version() AS version");
  return result.rows[0]?.version ?? "unknown";
}
