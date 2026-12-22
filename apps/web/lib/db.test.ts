import { describe, expect, it } from "vitest";
import { translatePlaceholders } from "./db";

describe("SQL placeholder translation (SQLite → PostgreSQL)", () => {
  it("numbers placeholders in order", () => {
    expect(
      translatePlaceholders("SELECT * FROM t WHERE a = ? AND b = ?"),
    ).toBe("SELECT * FROM t WHERE a = $1 AND b = $2");
  });

  it("ignores question marks inside strings and comments", () => {
    expect(
      translatePlaceholders(
        "SELECT '?', \"weird?column\" FROM t WHERE x = ? -- really?\n/* and ? */ AND y = ?",
      ),
    ).toBe(
      "SELECT '?', \"weird?column\" FROM t WHERE x = $1 -- really?\n/* and ? */ AND y = $2",
    );
  });

  it("handles escaped quotes", () => {
    expect(translatePlaceholders("SELECT 'it''s ?' WHERE a = ?")).toBe(
      "SELECT 'it''s ?' WHERE a = $1",
    );
  });
});
