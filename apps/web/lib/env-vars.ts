import { getDb } from "./db";
import { canWriteProject, getProject } from "./projects";
import { decryptSecret, encryptSecret, maskSecret } from "./secrets";
import { StudioError } from "./studio-database";

/**
 * Variables d'environnement d'un projet, stockées CHIFFRÉES.
 * Les valeurs complètes ne quittent jamais le serveur : l'API n'expose
 * que des valeurs masquées.
 */
export type EnvEnvironment = "development" | "preview" | "production";

export const ENV_ENVIRONMENTS: EnvEnvironment[] = [
  "development",
  "preview",
  "production",
];

export type EnvVarSummary = {
  id: string;
  key: string;
  environment: EnvEnvironment;
  maskedValue: string;
  updatedAt: string;
};

const KEY_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;

type EnvVarRow = {
  id: string;
  project_id: string;
  key: string;
  value: string;
  environment: EnvEnvironment;
  created_at: string;
  updated_at: string;
};

async function requireAccess(
  owner: string,
  projectId: string,
  write: boolean,
): Promise<void> {
  const project = await getProject(owner, projectId);
  if (!project) throw new StudioError("Project not found", "not_found");
  if (write && !(await canWriteProject(owner, project))) {
    throw new StudioError(
      "You do not have edit rights on this project",
      "forbidden",
    );
  }
}

function toSummary(row: EnvVarRow): EnvVarSummary {
  return {
    id: row.id,
    key: row.key,
    environment: row.environment,
    maskedValue: maskSecret(decryptSecret(row.value)),
    updatedAt: row.updated_at,
  };
}

export async function listEnvVars(
  owner: string,
  projectId: string,
): Promise<EnvVarSummary[]> {
  await requireAccess(owner, projectId, false);
  const db = await getDb();
  const rows = await db.all<EnvVarRow>(
    "SELECT * FROM project_env_vars WHERE project_id = ? ORDER BY environment, key",
    [projectId],
  );
  return rows.map(toSummary);
}

export async function saveEnvVar(
  owner: string,
  projectId: string,
  input: { key: string; value: string; environment: EnvEnvironment },
): Promise<EnvVarSummary> {
  await requireAccess(owner, projectId, true);
  const key = input.key.trim().toUpperCase();
  if (!KEY_PATTERN.test(key)) {
    throw new StudioError(
      "Key must look like DATABASE_URL (uppercase letters, digits, underscore)",
      "invalid",
    );
  }
  if (!input.value) {
    throw new StudioError("Value is required", "invalid");
  }
  const environment: EnvEnvironment = ENV_ENVIRONMENTS.includes(
    input.environment,
  )
    ? input.environment
    : "development";

  const db = await getDb();
  const now = new Date().toISOString();
  const encrypted = encryptSecret(input.value);
  const existing = await db.get<{ id: string }>(
    "SELECT id FROM project_env_vars WHERE project_id = ? AND key = ? AND environment = ?",
    [projectId, key, environment],
  );

  if (existing) {
    await db.run(
      "UPDATE project_env_vars SET value = ?, updated_at = ? WHERE id = ?",
      [encrypted, now, existing.id],
    );
  } else {
    await db.run(
      "INSERT INTO project_env_vars (id, project_id, key, value, environment, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        `env_${Math.random().toString(36).slice(2, 10)}`,
        projectId,
        key,
        encrypted,
        environment,
        now,
        now,
      ],
    );
  }

  const row = await db.get<EnvVarRow>(
    "SELECT * FROM project_env_vars WHERE project_id = ? AND key = ? AND environment = ?",
    [projectId, key, environment],
  );
  if (!row) throw new StudioError("Env var not found after save", "not_found");
  return toSummary(row);
}

export async function deleteEnvVar(
  owner: string,
  projectId: string,
  envVarId: string,
): Promise<boolean> {
  await requireAccess(owner, projectId, true);
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM project_env_vars WHERE id = ? AND project_id = ?",
    [envVarId, projectId],
  );
  return result.changes > 0;
}

/**
 * Lecture serveur uniquement (runtimes, fonctions backend).
 * Ne jamais exposer cette fonction au navigateur.
 */
export async function getServerEnvValue(
  projectId: string,
  key: string,
  environment: EnvEnvironment,
): Promise<string | undefined> {
  const db = await getDb();
  const row = await db.get<{ value: string }>(
    "SELECT value FROM project_env_vars WHERE project_id = ? AND key = ? AND environment = ?",
    [projectId, key, environment],
  );
  return row ? decryptSecret(row.value) : undefined;
}

/**
 * Toutes les variables d'un projet pour un environnement, déchiffrées.
 * Réservé au serveur (sandbox des fonctions, runtimes).
 */
export async function getServerEnv(
  projectId: string,
  environment: EnvEnvironment,
): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.all<{ key: string; value: string }>(
    "SELECT key, value FROM project_env_vars WHERE project_id = ? AND environment = ? ORDER BY key",
    [projectId, environment],
  );
  const env: Record<string, string> = {};
  for (const row of rows) {
    env[row.key] = decryptSecret(row.value);
  }
  return env;
}
