import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Base isolée et clé de chiffrement de test.
process.env.SPACECRAFT_DB_PATH = path.join(
  mkdtempSync(path.join(tmpdir(), "spacecraft-env-")),
  "test.db",
);
process.env.AUTH_SECRET = "test-secret-for-vitest";

const { getDb } = await import("./db");
const { upsertProject } = await import("./projects");
const { decryptSecret, encryptSecret, maskSecret } = await import("./secrets");
const { deleteEnvVar, getServerEnvValue, listEnvVars, saveEnvVar } =
  await import("./env-vars");

const owner = "env@test.dev";

async function setupProject(id: string) {
  await upsertProject(owner, { id, name: `Project ${id}`, document: {} });
}

describe("secrets", () => {
  it("encrypts and decrypts, masks values", () => {
    const encrypted = encryptSecret("sk_live_123456789");
    expect(encrypted).not.toContain("sk_live");
    expect(decryptSecret(encrypted)).toBe("sk_live_123456789");
    expect(maskSecret("sk_live_123456789")).toBe("sk••••89");
  });
});

describe("environment variables", () => {
  it("stores encrypted values and only returns masked ones", async () => {
    await setupProject("prj_env_1");
    const saved = await saveEnvVar(owner, "prj_env_1", {
      key: "stripe_secret_key",
      value: "sk_test_abcdef",
      environment: "development",
    });
    expect(saved.key).toBe("STRIPE_SECRET_KEY");
    expect(saved.maskedValue).not.toContain("abcdef");

    const list = await listEnvVars(owner, "prj_env_1");
    expect(list).toHaveLength(1);
    // La valeur complète ne sort jamais de la couche serveur.
    expect(JSON.stringify(list)).not.toContain("sk_test_abcdef");

    expect(
      await getServerEnvValue("prj_env_1", "STRIPE_SECRET_KEY", "development"),
    ).toBe("sk_test_abcdef");

    // Stockage chiffré en base.
    const database = await getDb();
    const row = await database.get<{ value: string }>(
      "SELECT value FROM project_env_vars WHERE project_id = ?",
      ["prj_env_1"],
    );
    expect(row?.value).not.toContain("sk_test_abcdef");

    // Mise à jour de la même clé + environnement.
    await saveEnvVar(owner, "prj_env_1", {
      key: "STRIPE_SECRET_KEY",
      value: "sk_test_updated",
      environment: "development",
    });
    expect(await listEnvVars(owner, "prj_env_1")).toHaveLength(1);
    expect(
      await getServerEnvValue("prj_env_1", "STRIPE_SECRET_KEY", "development"),
    ).toBe("sk_test_updated");

    // Environnements séparés.
    await saveEnvVar(owner, "prj_env_1", {
      key: "STRIPE_SECRET_KEY",
      value: "sk_prod",
      environment: "production",
    });
    expect(await listEnvVars(owner, "prj_env_1")).toHaveLength(2);

    // Isolation : un étranger n'accède pas au projet.
    await expect(
      saveEnvVar("stranger@test.dev", "prj_env_1", {
        key: "X_KEY",
        value: "v",
        environment: "development",
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    expect(await deleteEnvVar(owner, "prj_env_1", saved.id)).toBe(true);
  });

  it("validates keys and values", async () => {
    await setupProject("prj_env_2");
    await expect(
      saveEnvVar(owner, "prj_env_2", {
        key: "bad key",
        value: "v",
        environment: "development",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      saveEnvVar(owner, "prj_env_2", {
        key: "OK_KEY",
        value: "",
        environment: "development",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});
