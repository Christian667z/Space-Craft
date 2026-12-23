-- ============================================================
-- Space Craft - schéma PostgreSQL complet (production)
-- FICHIER GÉNÉRÉ : ne pas éditer à la main.
-- Source : db/migrations/postgres/*.sql
-- Régénérer : pnpm --filter @spacecraft/web db:export-schema
-- Appliquer  : pnpm --filter @spacecraft/web db:migrate
-- ============================================================

-- ----- 0001_platform.sql -----
-- ============================================================
-- Space Craft · 0001 · plateforme (comptes, projets, marketplace,
-- facturation, organisations, sécurité)
-- Source de vérité du schéma PostgreSQL de production.
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL,
  password_hash TEXT,
  email_verified_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS profiles (
  owner TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  banner_url TEXT,
  handle TEXT,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_idx
  ON profiles (handle) WHERE handle IS NOT NULL;

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS organization_members (
  org_id TEXT NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  member TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (org_id, member)
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  org_id TEXT REFERENCES organizations (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  document JSONB NOT NULL,
  preview_html TEXT,
  preview_status TEXT,
  preview_at TIMESTAMPTZ,
  preview_attempts INTEGER NOT NULL DEFAULT 0,
  preview_last_attempt_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects (owner);
CREATE INDEX IF NOT EXISTS projects_org_idx ON projects (org_id);

CREATE TABLE IF NOT EXISTS published_sites (
  slug TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  owner TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS published_sites_owner_idx ON published_sites (owner);

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  creator TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  price DOUBLE PRECISION NOT NULL DEFAULT 0,
  license TEXT NOT NULL DEFAULT 'commercial',
  status TEXT NOT NULL DEFAULT 'pending',
  thumbnail TEXT NOT NULL DEFAULT '',
  document JSONB NOT NULL,
  preview_html TEXT,
  tags TEXT,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS templates_status_idx ON templates (status);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  template_id TEXT NOT NULL,
  price DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS purchases_owner_idx ON purchases (owner);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS subscriptions_owner_idx ON subscriptions (owner);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS transactions_owner_idx ON transactions (owner);

CREATE TABLE IF NOT EXISTS creator_earnings (
  id TEXT PRIMARY KEY,
  creator TEXT NOT NULL,
  purchase_id TEXT NOT NULL UNIQUE,
  amount DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  payout_id TEXT,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS creator_earnings_creator_idx ON creator_earnings (creator);

CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  creator TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  provider_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS payouts_creator_idx ON payouts (creator);

CREATE TABLE IF NOT EXISTS admin_roles (
  owner TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  owner TEXT NOT NULL,
  template_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (owner, template_id)
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  hashed INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS password_reset_owner_idx
  ON password_reset_tokens (owner);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  token TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS email_verification_owner_idx
  ON email_verification_tokens (owner);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at BIGINT NOT NULL
);

-- ----- 0002_studios.sql -----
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

-- ----- 0003_backend_advanced.sql -----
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

-- ----- 0004_function_permissions.sql -----
-- ============================================================
-- Space Craft · 0004 · permissions des fonctions du Backend Studio
-- ============================================================

ALTER TABLE backend_functions
  ADD COLUMN IF NOT EXISTS access TEXT NOT NULL DEFAULT 'public';
ALTER TABLE backend_functions
  ADD COLUMN IF NOT EXISTS required_role TEXT;

-- ----- 0005_app_auth_security.sql -----
-- ============================================================
-- Space Craft · 0005 · sécurité des comptes applicatifs
-- (vérification d'email, récupération de mot de passe)
-- ============================================================

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS app_auth_tokens (
  token_hash TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  app_user_id TEXT NOT NULL REFERENCES app_users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS app_auth_tokens_user_idx
  ON app_auth_tokens (app_user_id);

-- ----- 0006_automation.sql -----
-- ============================================================
-- Space Craft · 0006 · Automation Studio
-- Workflows déclenchables (manuel, événement, planifié) et runs.
-- ============================================================

CREATE TABLE IF NOT EXISTS automation_workflows (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  trigger_type TEXT NOT NULL DEFAULT 'manual',
  trigger_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS automation_workflows_project_idx
  ON automation_workflows (project_id);

CREATE TABLE IF NOT EXISTS automation_runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  workflow_id TEXT NOT NULL,
  status TEXT NOT NULL,
  trigger JSONB NOT NULL DEFAULT '{}'::jsonb,
  logs JSONB NOT NULL DEFAULT '[]'::jsonb,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS automation_runs_workflow_idx
  ON automation_runs (workflow_id, started_at);

-- ----- 0007_deployments.sql -----
-- ============================================================
-- Space Craft · 0007 · publication full-stack
-- Déploiements versionnés : snapshot du design, API/auth/base/
-- automation restant live sous la même origine.
-- ============================================================

CREATE TABLE IF NOT EXISTS deployments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  version INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  document JSONB NOT NULL,
  url TEXT NOT NULL,
  published_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS deployments_project_idx
  ON deployments (project_id, version);
CREATE INDEX IF NOT EXISTS deployments_slug_idx
  ON deployments (slug, status);
CREATE UNIQUE INDEX IF NOT EXISTS deployments_one_active_idx
  ON deployments (slug) WHERE status = 'published';
