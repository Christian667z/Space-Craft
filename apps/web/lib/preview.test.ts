import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Base isolée : jamais celle du développement.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-preview-")),
  "test.db",
);

const { getDatabase } = await import("./db");
const { ensureProjectPreviews, renderProjectPreview } = await import("./preview");
const { upsertProject } = await import("./projects");

const owner = "preview@test.dev";

function validDocument() {
  return {
    version: 1,
    id: "prj_valid",
    name: "Valid",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    pages: [
      {
        id: "pg_1",
        name: "Home",
        path: "/",
        title: "Home",
        description: "",
        root: {
          id: "el_root",
          type: "page",
          props: {},
          styles: { base: {} },
          children: [],
        },
      },
    ],
    theme: { colors: {}, fonts: {}, spacing: {}, radius: {} },
    assets: [],
    settings: { language: "en" },
  };
}

type PreviewRow = {
  preview_status: string | null;
  preview_attempts: number;
  preview_last_attempt_at: string | null;
};

describe("preview generation", () => {
  it("rejects invalid documents", () => {
    expect(renderProjectPreview({})).toBeUndefined();
  });

  it("marks failures, backs off, and still processes other projects", async () => {
    await upsertProject(owner, {
      id: "prj_bad",
      name: "Bad",
      document: { invalid: true },
    });
    await upsertProject(owner, {
      id: "prj_good",
      name: "Good",
      document: validDocument(),
    });

    const database = getDatabase();
    await ensureProjectPreviews(owner);

    const bad = database
      .prepare(
        "SELECT preview_status, preview_attempts, preview_last_attempt_at FROM projects WHERE id = 'prj_bad'",
      )
      .get() as PreviewRow;
    expect(bad.preview_status).toBe("failed");
    expect(bad.preview_attempts).toBe(1);
    expect(bad.preview_last_attempt_at).toBeTruthy();

    // Le projet valide est traité malgré l'échec du premier.
    const good = database
      .prepare("SELECT preview_status FROM projects WHERE id = 'prj_good'")
      .get() as PreviewRow;
    expect(good.preview_status).toBe("ready");

    // Deuxième passage immédiat : backoff, pas de nouvelle tentative.
    await ensureProjectPreviews(owner);
    const badAfterBackoff = database
      .prepare("SELECT preview_attempts FROM projects WHERE id = 'prj_bad'")
      .get() as PreviewRow;
    expect(badAfterBackoff.preview_attempts).toBe(1);

    // Après le délai de backoff, une nouvelle tentative est faite.
    database
      .prepare("UPDATE projects SET preview_last_attempt_at = ? WHERE id = 'prj_bad'")
      .run(new Date(Date.now() - 20 * 60 * 1000).toISOString());
    await ensureProjectPreviews(owner);
    const badRetried = database
      .prepare("SELECT preview_attempts FROM projects WHERE id = 'prj_bad'")
      .get() as PreviewRow;
    expect(badRetried.preview_attempts).toBe(2);
  });
});
