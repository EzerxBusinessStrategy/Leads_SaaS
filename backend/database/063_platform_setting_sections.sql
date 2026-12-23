-- 063 | platform.setting_sections
-- Owner: platform operations. Super Admin typed platform settings.
-- Purpose: one versioned record per settings section: profile, branding, invoice_rules,
-- billing_policy, and usage_thresholds. The API validates each section before saving; the
-- values column is a JSON object and version supports optimistic concurrency.
-- Source: packages/database/migrations/0028_platform_setting_sections.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads and writes through
-- service-role functions after platform-admin authentication. Stores no secrets, tokens,
-- passwords, or tenant business records.
-- Deployment: 0028 applied on hosted project dsrkpowffwtmfcwelkwa on 2026-12-21 (verified: table, forced RLS, service-role-only functions).

CREATE TABLE platform.setting_sections (
  section_key text PRIMARY KEY,
  section_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
