-- 062 | platform.settings (RETIRED)
-- Owner: platform operations. Former Super Admin name/value configuration directory.
-- Source: packages/database/migrations/0027_platform_settings.sql
-- Retired by: packages/database/migrations/0028_platform_setting_sections.sql, which drops
-- platform.settings, its code sequence, and its functions. Replaced by 063 platform.setting_sections.
-- REFERENCE ONLY: do not run this file as a migration. Number 062 is kept for history.
-- Deployment: 0027 was applied on hosted project dsrkpowffwtmfcwelkwa and then retired by 0028.

CREATE TABLE platform.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_code text NOT NULL,
  name text NOT NULL,
  current_value text NOT NULL,
  availability text NOT NULL,
  state text NOT NULL DEFAULT 'not_configured',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
