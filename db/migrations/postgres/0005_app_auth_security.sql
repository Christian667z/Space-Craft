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
