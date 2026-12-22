-- ============================================================
-- Space Craft · 0004 · permissions des fonctions du Backend Studio
-- ============================================================

ALTER TABLE backend_functions
  ADD COLUMN IF NOT EXISTS access TEXT NOT NULL DEFAULT 'public';
ALTER TABLE backend_functions
  ADD COLUMN IF NOT EXISTS required_role TEXT;
