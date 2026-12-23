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
