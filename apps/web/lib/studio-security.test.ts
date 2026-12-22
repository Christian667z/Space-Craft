import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-security-")),
  "test.db",
);
process.env.AUTH_SECRET = "test-secret-for-vitest";

const { upsertProject } = await import("./projects");
const { createRecord, createTable } = await import("./studio-database");
const { createRoute, executeRoute } = await import("./studio-backend");
const {
  createAppRole,
  createAppUser,
  appLogin,
  handleAuthRuntime,
  resolveAppSession,
} = await import("./studio-auth");
const { createFunction, executeFunction } = await import("./studio-functions");
const { applyMiddleware, createMiddleware } = await import("./studio-middleware");
const { sanitizeSandboxResult } = await import("./function-sandbox");

const owner = "security@test.dev";

async function setupProject(id: string): Promise<void> {
  await upsertProject(owner, { id, name: `Project ${id}`, document: {} });
}

function auth(
  projectId: string,
  action: string,
  method: string,
  body: unknown,
  token: string | null = null,
  ip = "10.0.0.1",
) {
  return handleAuthRuntime(
    projectId,
    ["auth", action],
    method,
    body,
    token,
    ip,
  );
}

describe("app authentication hardening", () => {
  it("protects signup, verifies email, recovers password and revokes sessions", async () => {
    await setupProject("prj_sec_1");

    // Honeypot : un bot qui remplit le champ caché est refusé.
    const bot = await auth("prj_sec_1", "signup", "POST", {
      email: "bot@test.dev",
      password: "password123",
      website: "https://spam.example",
    });
    expect(bot?.status).toBe(400);

    // Inscription réelle : compte NON vérifié + jeton de vérification (dev).
    const signup = await auth("prj_sec_1", "signup", "POST", {
      email: "user@test.dev",
      password: "password123",
    });
    expect(signup?.status).toBe(201);
    const signupBody = signup?.body as {
      token: string;
      user: { emailVerified: boolean };
      verificationToken?: string;
    };
    expect(signupBody.user.emailVerified).toBe(false);
    expect(signupBody.verificationToken).toBeTruthy();
    const signupSession = await resolveAppSession("prj_sec_1", signupBody.token);
    expect(signupSession?.emailVerified).toBe(false);

    // Une identité non vérifiée n'accède pas aux endpoints `authenticated`.
    const table = await createTable(owner, "prj_sec_1", {
      name: "Private",
      columns: [{ key: "name", label: "Name", type: "text" }],
    });
    await createRecord(owner, "prj_sec_1", table.id, { name: "Secret" });
    await createRoute(owner, "prj_sec_1", {
      method: "GET",
      path: "/private",
      tableId: table.id,
      operation: "list",
      access: "authenticated",
    });
    const unverified = await executeRoute(
      "prj_sec_1",
      "GET",
      "/private",
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: signupSession },
    );
    expect(unverified.status).toBe(403);
    expect(JSON.stringify(unverified.body)).toContain("email_not_verified");

    // Vérification de l'email (jeton à usage unique).
    const verify = await auth("prj_sec_1", "verify-email", "POST", {
      token: signupBody.verificationToken,
    });
    expect(verify?.status).toBe(200);
    const verifiedSession = await resolveAppSession("prj_sec_1", signupBody.token);
    expect(verifiedSession?.emailVerified).toBe(true);
    const verified = await executeRoute(
      "prj_sec_1",
      "GET",
      "/private",
      new URLSearchParams(),
      null,
      { identity: null, appIdentity: verifiedSession },
    );
    expect(verified.status).toBe(200);

    // Récupération de mot de passe : jeton de reset (dev), puis reset.
    const login = await appLogin("prj_sec_1", {
      email: "user@test.dev",
      password: "password123",
    });
    const sessionToken = (login.body as { token: string }).token;
    const forgot = await auth("prj_sec_1", "forgot-password", "POST", {
      email: "user@test.dev",
    });
    const resetToken = (forgot?.body as { resetToken?: string }).resetToken;
    expect(resetToken).toBeTruthy();

    const reset = await auth("prj_sec_1", "reset-password", "POST", {
      token: resetToken,
      password: "newPassword456",
    });
    expect(reset?.status).toBe(200);
    // Révocation globale : l'ancienne session ne vaut plus rien.
    expect(await resolveAppSession("prj_sec_1", sessionToken)).toBeNull();
    // L'ancien mot de passe ne marche plus, le nouveau oui.
    expect(
      (
        await appLogin("prj_sec_1", {
          email: "user@test.dev",
          password: "password123",
        })
      ).status,
    ).toBe(401);
    const relogin = await appLogin("prj_sec_1", {
      email: "user@test.dev",
      password: "newPassword456",
    });
    expect(relogin.status).toBe(200);

    // Déconnexion globale explicite.
    const token = (relogin.body as { token: string }).token;
    const logoutAll = await auth("prj_sec_1", "logout-all", "POST", {}, token);
    expect(logoutAll?.status).toBe(200);
    expect((logoutAll?.body as { revoked: number }).revoked).toBeGreaterThan(0);
    expect(await resolveAppSession("prj_sec_1", token)).toBeNull();
  });

  it("rate-limits signups per IP (bot protection)", async () => {
    await setupProject("prj_sec_2");
    const ip = "203.0.113.9";
    const results: number[] = [];
    for (let index = 0; index < 6; index++) {
      const response = await auth(
        "prj_sec_2",
        "signup",
        "POST",
        { email: `bot-${index}@test.dev`, password: "password123" },
        null,
        ip,
      );
      results.push(response?.status ?? 0);
    }
    expect(results.slice(0, 5).every((status) => status === 201)).toBe(true);
    expect(results[5]).toBe(429);
  });
});

describe("function permissions", () => {
  it("enforces access and required roles on functions", async () => {
    await setupProject("prj_sec_3");
    await createFunction(owner, "prj_sec_3", {
      name: "Secret",
      method: "GET",
      path: "/secret",
      access: "authenticated",
      code: `return { status: 200, body: { ok: true } };`,
    });

    // Sans identité : refusé.
    const anonymous = await executeFunction("prj_sec_3", "GET", "/secret", {
      query: {},
      body: null,
    });
    expect(anonymous?.status).toBe(401);

    // Avec une session Space Craft : autorisé.
    const signed = await executeFunction("prj_sec_3", "GET", "/secret", {
      query: {},
      body: null,
      identity: "someone@test.dev",
    });
    expect(signed?.ok).toBe(true);

    // Rôle applicatif requis.
    const role = await createAppRole(owner, "prj_sec_3", "editor");
    await createAppUser(owner, "prj_sec_3", {
      email: "editor@test.dev",
      password: "password123",
      roleIds: [role.id],
    });
    const login = await appLogin("prj_sec_3", {
      email: "editor@test.dev",
      password: "password123",
    });
    const identity = await resolveAppSession(
      "prj_sec_3",
      (login.body as { token: string }).token,
    );
    await createFunction(owner, "prj_sec_3", {
      name: "Editors only",
      method: "GET",
      path: "/editor",
      requiredRole: "editor",
      code: `return { status: 200, body: { editor: true } };`,
    });
    const withoutRole = await executeFunction("prj_sec_3", "GET", "/editor", {
      query: {},
      body: null,
      appIdentity: { ...identity!, roles: [] },
    });
    expect(withoutRole?.status).toBe(403);
    const withRole = await executeFunction("prj_sec_3", "GET", "/editor", {
      query: {},
      body: null,
      appIdentity: identity,
    });
    expect(withRole?.ok).toBe(true);
  });
});

describe("middleware exemptions", () => {
  it("never blocks public auth endpoints with a global auth middleware", async () => {
    await setupProject("prj_sec_4");
    await createMiddleware(owner, "prj_sec_4", {
      name: "Auth",
      type: "auth",
    });
    const blocked = await applyMiddleware("prj_sec_4", {
      method: "POST",
      ip: "1.1.1.1",
      hasIdentity: false,
    });
    expect(blocked.blocked?.status).toBe(401);

    const publicAuth = await applyMiddleware(
      "prj_sec_4",
      { method: "POST", ip: "1.1.1.1", hasIdentity: false },
      { skipAuth: true },
    );
    expect(publicAuth.blocked).toBeUndefined();
  });
});

describe("function response validation", () => {
  const base = { ok: true, status: 200, body: { hello: "world" }, logs: [] };

  it("rejects an invalid HTTP status", () => {
    const result = sanitizeSandboxResult({ ...base, status: 9999 });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(500);
    expect(result.error).toContain("status");
  });

  it("drops unsafe headers and keeps valid ones", () => {
    const result = sanitizeSandboxResult({
      ...base,
      headers: {
        "X-Good": "yes",
        "X-Injected": "a\r\nSet-Cookie: evil=1",
        "Bad Name": "x",
      },
    });
    expect(result.headers).toEqual({ "X-Good": "yes" });
    expect(
      result.logs.filter((log) => log.level === "warn").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("removes the body of 204 responses", () => {
    const result = sanitizeSandboxResult({ ...base, status: 204 });
    expect(result.status).toBe(204);
    expect(result.body).toBeNull();
  });
});
