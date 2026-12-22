import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Base isolée : jamais celle du développement.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-api-")),
  "test.db",
);

// L'authentification est mockée : on teste les routes, pas Auth.js.
vi.mock("@/auth", () => ({ auth: vi.fn() }));

const { auth } = await import("@/auth");
const { getDb } = await import("./db");
const projectsRoute = await import("../app/api/projects/route");
const previewRoute = await import("../app/api/projects/[id]/preview/route");
const favoriteRoute = await import(
  "../app/api/marketplace/templates/[id]/favorite/route"
);

const mockedAuth = vi.mocked(auth);

const OWNER = "api@test.dev";

function signIn(email: string | null) {
  mockedAuth.mockResolvedValue(
    (email ? { user: { email } } : null) as never,
  );
}

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validDocument(id: string) {
  return {
    version: 1,
    id,
    name: "API doc",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    pages: [
      {
        id: "pg_api",
        name: "Home",
        path: "/",
        title: "Home",
        description: "",
        root: {
          id: "el_api_root",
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

async function ensureTemplate(id: string) {
  const database = await getDb();
  const now = new Date().toISOString();
  await database.run(
    `INSERT INTO templates
      (id, creator, name, description, category, price, license, status, thumbnail, document, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO NOTHING`,
    [
      id,
      OWNER,
      "API Template",
      "Template for API tests",
      "Business",
      0,
      "commercial",
      "approved",
      "linear-gradient(135deg, #F42902, #C6FB00)",
      JSON.stringify(validDocument("prj_template")),
      now,
      now,
    ],
  );
}

describe("POST /api/projects", () => {
  beforeEach(() => mockedAuth.mockReset());

  it("rejects unauthenticated users (401)", async () => {
    signIn(null);
    const response = await projectsRoute.POST(
      jsonRequest("http://localhost/api/projects", {
        id: "prj_api_1",
        name: "API",
        document: validDocument("prj_api_1"),
      }),
    );
    expect(response.status).toBe(401);
  });

  it("creates a project for the signed-in user", async () => {
    signIn(OWNER);
    const response = await projectsRoute.POST(
      jsonRequest("http://localhost/api/projects", {
        id: "prj_api_2",
        name: "API project",
        document: validDocument("prj_api_2"),
      }),
    );
    expect(response.status).toBe(200);
    const data = (await response.json()) as { project: { name: string } };
    expect(data.project.name).toBe("API project");
  });

  it("rejects an invalid document (400)", async () => {
    signIn(OWNER);
    const response = await projectsRoute.POST(
      jsonRequest("http://localhost/api/projects", {
        id: "prj_api_3",
        name: "API",
        document: {},
      }),
    );
    expect(response.status).toBe(400);
  });
});

describe("POST /api/projects/[id]/preview", () => {
  const context = (id: string) => ({ params: Promise.resolve({ id }) });

  beforeEach(() => mockedAuth.mockReset());

  it("rejects unauthenticated users (401)", async () => {
    signIn(null);
    const response = await previewRoute.POST(
      new Request("http://localhost/api/projects/prj_api_2/preview", {
        method: "POST",
      }),
      context("prj_api_2"),
    );
    expect(response.status).toBe(401);
  });

  it("regenerates the preview for the owner", async () => {
    signIn(OWNER);
    const response = await previewRoute.POST(
      new Request("http://localhost/api/projects/prj_api_2/preview", {
        method: "POST",
      }),
      context("prj_api_2"),
    );
    expect(response.status).toBe(200);
  });

  it("refuses another user", async () => {
    signIn("stranger@test.dev");
    const response = await previewRoute.POST(
      new Request("http://localhost/api/projects/prj_api_2/preview", {
        method: "POST",
      }),
      context("prj_api_2"),
    );
    expect(response.status).not.toBe(200);
  });
});

describe("POST /api/marketplace/templates/[id]/favorite", () => {
  const context = (id: string) => ({ params: Promise.resolve({ id }) });

  beforeEach(() => mockedAuth.mockReset());

  it("rejects unauthenticated users (401)", async () => {
    signIn(null);
    const response = await favoriteRoute.POST(
      jsonRequest("http://localhost/api/marketplace/templates/tpl_api/favorite", {}),
      context("tpl_api"),
    );
    expect(response.status).toBe(401);
  });

  it("sets the desired state idempotently", async () => {
    await ensureTemplate("tpl_api");
    signIn(OWNER);
    const request = () =>
      jsonRequest("http://localhost/api/marketplace/templates/tpl_api/favorite", {
        favorited: true,
      });
    const first = (await (
      await favoriteRoute.POST(request(), context("tpl_api"))
    ).json()) as { favorited: boolean };
    const second = (await (
      await favoriteRoute.POST(request(), context("tpl_api"))
    ).json()) as { favorited: boolean };
    expect(first.favorited).toBe(true);
    expect(second.favorited).toBe(true);
  });
});
