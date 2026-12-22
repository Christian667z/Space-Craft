-- ============================================================
-- Space Craft · 0003 · Backend Studio avancé : fonctions sandbox,
-- Authentication Builder (identités, sessions, rôles), middleware
-- ============================================================

ALTER TABLE backend_routes ADD COLUMN IF NOT EXISTS required_role TEXT;

CREATE TABLE IF NOT EXISTS backend_functions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'POST',
  code TEXT NOT NULL,
  timeout_ms INTEGER NOT NULL DEFAULT 2000,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS backend_functions_unique_idx
  ON backend_functions (project_id, method, path);

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_idx
  ON app_users (project_id, email);

CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL REFERENCES app_users (id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS app_sessions_user_idx ON app_sessions (app_user_id);

CREATE TABLE IF NOT EXISTS app_roles (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS app_roles_name_idx
  ON app_roles (project_id, name);

CREATE TABLE IF NOT EXISTS app_user_roles (
  app_user_id TEXT NOT NULL REFERENCES app_users (id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES app_roles (id) ON DELETE CASCADE,
  PRIMARY KEY (app_user_id, role_id)
);

CREATE TABLE IF NOT EXISTS backend_middleware (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  config JSONB NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS backend_middleware_project_idx
  ON backend_middleware (project_id);
