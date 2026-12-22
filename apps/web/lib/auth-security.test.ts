import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Base isolée : jamais celle du développement.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-auth-")),
  "test.db",
);
// Mode dev : les liens (vérification, reset) sont renvoyés à l'écran faute
// de service d'email configuré dans l'environnement de test.
process.env.AUTH_DEV_EMAIL = "1";

// L'authentification est mockée pour les routes protégées.
vi.mock("@/auth", () => ({ auth: vi.fn() }));

const { auth } = await import("@/auth");
const { getDb } = await import("./db");
const { rateLimit, resetRateLimit } = await import("./rate-limit");
const {
  consumeResetToken,
  createResetToken,
  createVerificationToken,
  getUser,
  isEmailVerified,
  setUserPassword,
  verifyEmailToken,
  verifyPassword,
} = await import("./users");
const registerRoute = await import("../app/api/auth/register/route");
const passwordRoute = await import("../app/api/account/password/route");

const mockedAuth = vi.mocked(auth);

let counter = 0;
function uniqueEmail(): string {
  counter++;
  return `user-${counter}-${Date.now()}@test.dev`;
}

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("registration and email verification", () => {
  it("creates an unverified account and a single-use verification link", async () => {
    const email = uniqueEmail();
    const response = await registerRoute.POST(
      jsonRequest("http://localhost/api/auth/register", {
        email,
        password: "SuperSecret123",
      }),
    );
    expect(response.status).toBe(201);
    const data = (await response.json()) as { verifyPath?: string };
    expect((await getUser(email))?.emailVerifiedAt).toBeUndefined();
    expect(data.verifyPath).toContain("/verify-email?token=");

    // doublon refusé
    const duplicate = await registerRoute.POST(
      jsonRequest("http://localhost/api/auth/register", {
        email,
        password: "SuperSecret123",
      }),
    );
    expect(duplicate.status).toBe(409);

    // le lien fonctionne une seule fois
    const token = data.verifyPath!.split("token=")[1];
    expect(await verifyEmailToken(token)).toBe(true);
    expect(await isEmailVerified(email)).toBe(true);
    expect(await verifyEmailToken(token)).toBe(false);
  });

  it("rejects an expired verification link", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "SuperSecret123");
    const token = await createVerificationToken(email);
    const db = await getDb();
    await db.run("UPDATE email_verification_tokens SET expires_at = ?", [
      new Date(Date.now() - 1000).toISOString(),
    ]);
    expect(await verifyEmailToken(token)).toBe(false);
    expect(await isEmailVerified(email)).toBe(false);
  });
});

describe("password reset tokens", () => {
  it("resets the password exactly once", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "OldPassword123");
    const token = await createResetToken(email);

    expect(await consumeResetToken(token, "NewPassword123")).toBe(true);
    expect(await verifyPassword(email, "NewPassword123")).toBe(true);

    // réutilisation refusée
    expect(await consumeResetToken(token, "OtherPassword123")).toBe(false);
  });

  it("rejects expired tokens", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "OldPassword123");
    const token = await createResetToken(email);
    const db = await getDb();
    await db.run("UPDATE password_reset_tokens SET expires_at = ? WHERE owner = ?", [
      new Date(Date.now() - 1000).toISOString(),
      email,
    ]);
    expect(await consumeResetToken(token, "NewPassword123")).toBe(false);
  });

  it("invalidates previous tokens when a new one is requested", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "OldPassword123");
    const first = await createResetToken(email);
    const second = await createResetToken(email);
    expect(await consumeResetToken(first, "NewPassword123")).toBe(false);
    expect(await consumeResetToken(second, "NewPassword123")).toBe(true);
  });

  it("lets only one of two simultaneous requests succeed", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "OldPassword123");
    const token = await createResetToken(email);
    const results = await Promise.all([
      consumeResetToken(token, "FirstPassword123"),
      consumeResetToken(token, "SecondPassword123"),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("stores only the token hash, never the raw token", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "OldPassword123");
    const token = await createResetToken(email);
    const db = await getDb();
    const row = await db.get<{ token: string }>(
      "SELECT token FROM password_reset_tokens WHERE owner = ?",
      [email],
    );
    expect(row?.token).not.toBe(token);
    expect(row?.token).toHaveLength(64); // sha256 hex
  });
});

describe("rate limiting", () => {
  it("limits attempts and persists the counter in the database", async () => {
    const key = `test:${Date.now()}`;
    expect((await rateLimit(key, 2, 60_000)).allowed).toBe(true);
    expect((await rateLimit(key, 2, 60_000)).allowed).toBe(true);
    expect((await rateLimit(key, 2, 60_000)).allowed).toBe(false);

    const db = await getDb();
    const row = await db.get<{ count: number }>(
      "SELECT count FROM rate_limits WHERE key = ?",
      [key],
    );
    expect(Number(row?.count)).toBe(3);

    await resetRateLimit(key);
    expect((await rateLimit(key, 2, 60_000)).allowed).toBe(true);
  });
});

describe("POST /api/account/password", () => {
  it("requires the current password when one is already set", async () => {
    const email = uniqueEmail();
    await setUserPassword(email, "CurrentPass123");
    mockedAuth.mockResolvedValue({ user: { email } } as never);

    const missing = await passwordRoute.POST(
      jsonRequest("http://localhost/api/account/password", {
        password: "NewPassword123",
      }),
    );
    expect(missing.status).toBe(400);

    const wrong = await passwordRoute.POST(
      jsonRequest("http://localhost/api/account/password", {
        currentPassword: "WrongPass123",
        password: "NewPassword123",
      }),
    );
    expect(wrong.status).toBe(400);

    const ok = await passwordRoute.POST(
      jsonRequest("http://localhost/api/account/password", {
        currentPassword: "CurrentPass123",
        password: "NewPassword123",
      }),
    );
    expect(ok.status).toBe(200);
    expect(await verifyPassword(email, "NewPassword123")).toBe(true);
  });

  it("rejects unauthenticated requests", async () => {
    mockedAuth.mockResolvedValue(null as never);
    const response = await passwordRoute.POST(
      jsonRequest("http://localhost/api/account/password", {
        password: "NewPassword123",
      }),
    );
    expect(response.status).toBe(401);
  });
});
