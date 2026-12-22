import { describe, expect, it } from "vitest";
import {
  checksum,
  convertSqliteValue,
  diffMigrations,
  migrationVersion,
  quoteIdent,
  sortMigrationFiles,
  topologicalOrder,
} from "./postgres-migrate";

describe("PostgreSQL migration helpers", () => {
  it("sorts migration files numerically and ignores non-SQL files", () => {
    expect(
      sortMigrationFiles(["0010_more.sql", "README.md", "0002_b.sql", "0001_a.sql"]),
    ).toEqual(["0001_a.sql", "0002_b.sql", "0010_more.sql"]);
    expect(migrationVersion("0001_a.sql")).toBe("0001_a");
    expect(migrationVersion("notes.txt")).toBeNull();
  });

  it("diffs applied migrations against disk", () => {
    const files = [
      { version: "0001_a", name: "0001_a.sql", checksum: checksum("a") },
      { version: "0002_b", name: "0002_b.sql", checksum: checksum("b2") },
      { version: "0003_c", name: "0003_c.sql", checksum: checksum("c") },
    ];
    const diff = diffMigrations(
      {
        "0001_a": checksum("a"),
        "0002_b": checksum("b1"), // modifiée après application
        "0000_old": checksum("old"), // disparue du disque
      },
      files,
    );
    expect(diff.pending).toEqual(["0003_c"]);
    expect(diff.modified).toEqual(["0002_b"]);
    expect(diff.missing).toEqual(["0000_old"]);
  });

  it("orders tables so that parents are inserted before children", () => {
    const { order, cycles } = topologicalOrder(
      ["records", "tables", "projects"],
      [
        ["records", "tables"],
        ["tables", "projects"],
      ],
    );
    expect(order.indexOf("projects")).toBeLessThan(order.indexOf("tables"));
    expect(order.indexOf("tables")).toBeLessThan(order.indexOf("records"));
    expect(cycles).toEqual([]);
  });

  it("keeps undecidable tables at the end when there is a cycle", () => {
    const { order, cycles } = topologicalOrder(
      ["a", "b", "c"],
      [
        ["a", "b"],
        ["b", "a"],
      ],
    );
    expect(order[0]).toBe("c");
    expect(cycles.sort()).toEqual(["a", "b"]);
    expect(order).toHaveLength(3);
  });

  it("converts SQLite values to PostgreSQL types", () => {
    expect(convertSqliteValue(1, "boolean")).toBe(true);
    expect(convertSqliteValue(0, "boolean")).toBe(false);
    expect(convertSqliteValue("true", "boolean")).toBe(true);
    expect(convertSqliteValue('{"a":1}', "jsonb")).toEqual({ a: 1 });
    expect(convertSqliteValue("42", "integer")).toBe(42);
    expect(convertSqliteValue("9007199254740993", "bigint")).toBe(
      "9007199254740993",
    );
    expect(convertSqliteValue("2026-01-02 03:04:05", "timestamp with time zone")).toBe(
      "2026-01-02T03:04:05",
    );
    expect(convertSqliteValue(null, "text")).toBeNull();
    expect(convertSqliteValue("hello", "text")).toBe("hello");
  });

  it("quotes identifiers safely", () => {
    expect(quoteIdent("Users")).toBe('"Users"');
    expect(quoteIdent('we"ird')).toBe('"we""ird"');
  });
});
