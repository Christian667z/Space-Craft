-- ============================================================
-- Space Craft · 0002 · studios (Database, Backend, variables
-- d'environnement, historique des migrations de schéma)
-- ============================================================

-- Variables d'environnement par projet (valeurs chiffrées côté app).
CREATE TABLE IF NOT EXISTS project_env_vars (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'development',
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS project_env_vars_unique_idx
  ON project_env_vars (project_id, key, environment);

-- Database Studio : tables logiques et enregistrements d'un projet.
CREATE TABLE IF NOT EXISTS studio_tables (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  columns JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS studio_tables_project_idx ON studio_tables (project_id);

CREATE TABLE IF NOT EXISTS studio_records (
  id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS studio_records_table_idx ON studio_records (table_id);

-- Historique des migrations de schéma du Database Studio.
CREATE TABLE IF NOT EXISTS studio_migrations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  table_id TEXT,
  action TEXT NOT NULL,
  before JSONB,
  after JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  rolled_back_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS studio_migrations_project_idx
  ON studio_migrations (project_id);

-- Backend Studio : routes API du projet et journal d'exécution.
CREATE TABLE IF NOT EXISTS backend_routes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  table_id TEXT,
  operation TEXT NOT NULL,
  auth_required INTEGER NOT NULL DEFAULT 0,
  access TEXT NOT NULL DEFAULT 'public',
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS backend_routes_unique_idx
  ON backend_routes (project_id, method, path);

CREATE TABLE IF NOT EXISTS backend_logs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS backend_logs_project_idx ON backend_logs (project_id);
