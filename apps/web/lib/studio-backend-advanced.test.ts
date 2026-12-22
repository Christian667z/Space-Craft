import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Base isolée et clé de chiffrement de test.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-advanced-")),
  "test.db",
);
process.env.AUTH_SECRET = "test-secret-for-vitest";

const { upsertProject } = await import("./projects");
const { saveEnvVar } = await import("./env-vars");
const { runFunctionInSandbox } = await import("./function-sandbox");
const {
  createFunction,
  executeFunction,
} = await import("./studio-functions");
const {
  appLogin,
  createAppRole,
  createAppUser,
  resolveAppSession,
} = await import("./studio-auth");
const {
  applyMiddleware,
  createMiddleware,
} = await import("./studio-middleware");
const { buildDocs, buildOpenApi } = await import("./studio-docs");
const { createRecord, createTable } = await import("./studio-database");
const { createRoute, executeRoute } = await import("./studio-backend");

const owner = "advanced@test.dev";

async function setupProject(id: string): Promise<void> {
  await upsertProject(owner, { id, name: `Project ${id}`, document: {} });
}

describe("function sandbox", () => {
  it("runs code and returns a structured response", async () => {
    const result = await runFunctionInSandbox(
      `console.log("hello", 42);
       return { status: 201, body: { ok: true, received: input.body } };`,
      { body: { value: 7 } },
    );
    expect(result.ok).toBe(true);
    expect(result.status).toBe(201);
    expect(result.body).toEqual({ ok: true, received: { value: 7 } });
    expect(result.logs[0]).toEqual({ level: "log", message: "hello 42" });
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("does not expose require, process or fetch", async () => {
    const result = await runFunctionInSandbox(
      `return { status: 200, body: {
         process: typeof process,
         require: typeof require,
         fetch: typeof fetch,
         // eval reste dans le bac à sable QuickJS : aucun objet hôte accessible.
         evalHost: eval("typeof process") + "/" + String(eval("1+1")),
       } };`,
      {},
    );
    expect(result.ok).toBe(true);
    expect(result.body).toEqual({
      process: "undefined",
      require: "undefined",
      fetch: "undefined",
      evalHost: "undefined/2",
    });
  });

  it("stops an infinite loop", async () => {
    const result = await runFunctionInSandbox("while (true) {}", {}, {
      timeoutMs: 250,
    });
    expect(result.ok).toBe(false);
    expect(String(result.error).toLowerCase()).toContain("timed out");
  });

  it("reports user errors without crashing", async () => {
    const result = await runFunctionInSandbox(`throw new Error("boom");`, {});
    expect(result.ok).toBe(false);
    expect(result.error).toBe("boom");
    expect(result.status).toBe(500);
  });
});

describe("Backend Studio advanced", () => {
  it("executes a function with env vars and identity at runtime", async () => {
    await setupProject("prj_adv_1");
    await saveEnvVar(owner, "prj_adv_1", {
      key: "MY_SECRET",
      value: "s3cret",
      environment: "development",
    });
    await createFunction(owner, "prj_adv_1", {
      name: "Hello",
      method: "POST",
      path: "/hello",
      code: `return { status: 200, body: { secret: input.env.MY_SECRET, user: input.user.email, body: input.body } };`,
    });
    const result = await executeFunction("prj_adv_1", "POST", "/hello", {
      query: {},
      body: { a: 1 },
      identity: "app@test.dev",
    });
    expect(result?.ok).toBe(true);
    expect(result?.body).toEqual({
      secret: "s3cret",
      user: "app@test.dev",
      body: { a: 1 },
    });
    expect(
      await executeFunction("prj_adv_1", "POST", "/missing", {
        query: {},
        body: null,
      }),
    ).toBeUndefined();
  });

  it("creates app identities, sessions and role-protected routes", async () => {
    await setupProject("prj_adv_2");
    const table = await createTable(owner, "prj_adv_2", {
      name: "Posts",
      columns: [{ key: "title", label: "Title", type: "text" }],
    });
    await createRecord(owner, "prj_adv_2", table.id, { title: "Hello" });
    const role = await createAppRole(owner, "prj_adv_2", "editor");
    await createAppUser(owner, "prj_adv_2", {
      email: "Reader@Test.dev",
      password: "password123",
      roleIds: [role.id],
    });
    await createRoute(owner, "prj_adv_2", {
      method: "GET",
      path: "/posts",
      tableId: table.id,
      operation: "list",
      access: "authenticated",
      requiredRole: "editor",
    });

    const login = await appLogin("prj_adv_2", {
      email: "reader@test.dev",
      password: "password123",
    });
    expect(login.status).toBe(200);
    const token = (login.body as { token: string }).token;
    const identity = await resolveAppSession("prj_adv_2", token);
    expect(identity?.email).toBe("reader@test.dev");
    expect(identity?.roles).toEqual(["editor"]);

    // Sans rôle : refusé. Avec le rôle : accepté.
    const withoutRole = await executeRoute(
      "prj_adv_2",
      "GET",
      "/posts",
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: { ...identity!, roles: [] } },
    );
    expect(withoutRole.status).toBe(403);

    const withRole = await executeRoute(
      "prj_adv_2",
      "GET",
      "/posts",
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: identity },
    );
    expect(withRole.status).toBe(200);

    // Mauvais mot de passe : message générique.
    const bad = await appLogin("prj_adv_2", {
      email: "reader@test.dev",
      password: "wrong-password",
    });
    expect(bad.status).toBe(401);
    expect(JSON.stringify(bad.body)).not.toContain("reader@test.dev");
  });

  it("applies middleware in order (headers, CORS, auth)", async () => {
    await setupProject("prj_adv_3");
    await createMiddleware(owner, "prj_adv_3", {
      name: "Custom header",
      type: "header",
      config: { name: "X-Powered-By", value: "SpaceCraft" },
    });
    const withHeader = await applyMiddleware("prj_adv_3", {
      method: "GET",
      ip: "1.1.1.1",
      hasIdentity: false,
    });
    expect(withHeader.headers["X-Powered-By"]).toBe("SpaceCraft");
    expect(withHeader.blocked).toBeUndefined();

    await createMiddleware(owner, "prj_adv_3", {
      name: "CORS",
      type: "cors",
      config: { origin: "https://example.com" },
    });
    const preflight = await applyMiddleware("prj_adv_3", {
      method: "OPTIONS",
      ip: "1.1.1.1",
      hasIdentity: false,
    });
    expect(preflight.blocked?.status).toBe(204);
    expect(preflight.headers["Access-Control-Allow-Origin"]).toBe(
      "https://example.com",
    );

    await createMiddleware(owner, "prj_adv_3", {
      name: "Auth",
      type: "auth",
    });
    const blocked = await applyMiddleware("prj_adv_3", {
      method: "GET",
      ip: "1.1.1.1",
      hasIdentity: false,
    });
    expect(blocked.blocked?.status).toBe(401);
    const allowed = await applyMiddleware("prj_adv_3", {
      method: "GET",
      ip: "1.1.1.1",
      hasIdentity: true,
    });
    expect(allowed.blocked).toBeUndefined();
  });

  it("generates endpoint docs and an OpenAPI document", async () => {
    await setupProject("prj_adv_4");
    const table = await createTable(owner, "prj_adv_4", {
      name: "Tasks",
      columns: [
        { key: "title", label: "Title", type: "text", required: true },
        { key: "done", label: "Done", type: "boolean" },
      ],
    });
    await createRoute(owner, "prj_adv_4", {
      method: "GET",
      path: "/tasks",
      tableId: table.id,
      operation: "list",
    });
    await createRoute(owner, "prj_adv_4", {
      method: "POST",
      path: "/tasks",
      tableId: table.id,
      operation: "create",
    });
    await createFunction(owner, "prj_adv_4", {
      name: "Webhook",
      method: "POST",
      path: "/webhook",
    });

    const docs = await buildDocs(owner, "prj_adv_4");
    expect(docs.endpoints.some((endpoint) => endpoint.path === "/tasks")).toBe(true);
    expect(docs.endpoints.some((endpoint) => endpoint.path === "/webhook")).toBe(
      true,
    );
    expect(docs.endpoints.some((endpoint) => endpoint.path === "/auth/login")).toBe(
      true,
    );
    const create = docs.endpoints.find(
      (endpoint) => endpoint.path === "/tasks" && endpoint.method === "POST",
    );
    expect(create?.body?.title).toContain("required");

    const openapi = (await buildOpenApi(owner, "prj_adv_4")) as {
      openapi: string;
      paths: Record<string, Record<string, unknown>>;
    };
    expect(openapi.openapi).toBe("3.1.0");
    expect(openapi.paths["/tasks"].get).toBeTruthy();
    expect(openapi.paths["/tasks"].post).toBeTruthy();
    expect(openapi.paths["/auth/login"].post).toBeTruthy();
  });
});
