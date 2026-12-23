import { describe, expect, it } from "vitest";
import { normalizeApiSample } from "./live-preview";

describe("Design Studio live data preview", () => {
  it("reads a paginated CRUD list", () => {
    const sample = normalizeApiSample({
      data: [
        {
          id: "rec_1",
          tableId: "tbl_1",
          data: { name: "Griot", price: 750 },
          createdAt: "2026-12-22T10:00:00.000Z",
        },
      ],
      total: 7,
      page: 1,
      limit: 1,
    });
    expect(sample.fields).toEqual(["name", "price"]);
    expect(sample.count).toBe(7);
    expect(sample.record.name).toBe("Griot");
  });

  it("reads a single record response", () => {
    const sample = normalizeApiSample({
      data: { id: "rec_1", tableId: "tbl_1", data: { name: "Jus" } },
    });
    expect(sample.fields).toEqual(["name"]);
    expect(sample.count).toBe(1);
    expect(sample.record.name).toBe("Jus");
  });

  it("reads a raw function payload", () => {
    const sample = normalizeApiSample({ ok: true, shop: "Space Shop" });
    expect(sample.fields).toEqual(["ok", "shop"]);
  });

  it("handles empty and invalid payloads", () => {
    expect(normalizeApiSample({ data: [], total: 0 })).toEqual({
      fields: [],
      count: 0,
      record: {},
    });
    expect(normalizeApiSample({ data: null })).toEqual({
      fields: [],
      count: 0,
      record: {},
    });
    expect(normalizeApiSample(null)).toEqual({
      fields: [],
      count: 0,
      record: {},
    });
  });
});
