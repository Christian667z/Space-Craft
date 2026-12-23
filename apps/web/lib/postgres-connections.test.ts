import { describe, expect, it } from "vitest";
import { PostgresDb, type SqlPool } from "./db";

/**
 * Transactions PostgreSQL sur plusieurs connexions (chemin pool de production).
 * Un faux pool distribue des connexions distinctes pour vérifier que chaque
 * transaction fait son BEGIN/COMMIT/ROLLBACK sur UNE SEULE connexion.
 */

type LogEntry = { client: string; sql: string };

function createFakePool(): {
  pool: SqlPool;
  log: LogEntry[];
  released: string[];
} {
  const log: LogEntry[] = [];
  const released: string[] = [];
  let connections = 0;
  const pool: SqlPool = {
    connect: async () => {
      connections++;
      const id = `client-${connections}`;
      return {
        query: async (sql: string) => {
          log.push({ client: id, sql });
          return { rows: [], rowCount: 0 };
        },
        release: () => {
          released.push(id);
        },
      };
    },
  };
  return { pool, log, released };
}

describe("PostgreSQL pool transactions", () => {
  it("keeps each transaction on its own connection", async () => {
    const { pool, log, released } = createFakePool();
    const db = new PostgresDb(
      { query: async () => ({ rows: [], rowCount: 0 }) },
      pool,
    );

    // Deux transactions concurrentes, entrelacées par un await.
    await Promise.all([
      db.transaction(async (tx) => {
        await tx.run("INSERT one");
        await new Promise((resolve) => setTimeout(resolve, 5));
        await tx.run("UPDATE one");
      }),
      db.transaction(async (tx) => {
        await tx.run("INSERT two");
        await tx.run("UPDATE two");
      }),
    ]);

    const clients = [...new Set(log.map((entry) => entry.client))];
    expect(clients).toHaveLength(2);
    for (const client of clients) {
      const statements = log
        .filter((entry) => entry.client === client)
        .map((entry) => entry.sql);
      expect(statements[0]).toBe("BEGIN");
      expect(statements[statements.length - 1]).toBe("COMMIT");
    }
    expect(released.sort()).toEqual(clients.sort());
  });

  it("rolls back and releases on error", async () => {
    const { pool, log, released } = createFakePool();
    const db = new PostgresDb(
      { query: async () => ({ rows: [], rowCount: 0 }) },
      pool,
    );
    await expect(
      db.transaction(async (tx) => {
        await tx.run("INSERT broken");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(log.map((entry) => entry.sql)).toEqual([
      "BEGIN",
      "INSERT broken",
      "ROLLBACK",
    ]);
    expect(released).toEqual(["client-1"]);
  });

  it("translates placeholders and keeps JSON parameter semantics", () => {
    const db = new PostgresDb({ query: async () => ({ rows: [], rowCount: 0 }) });
    expect(db.forUpdate).toBe(" FOR UPDATE");
    expect(db.forShare).toBe(" FOR SHARE");
    expect(db.jsonExtract("data", "code")).toBe("(data -> 'code')");
    expect(db.jsonParam("SUP-1")).toBe('"SUP-1"');
    expect(db.jsonParam(12)).toBe("12");
  });
});
