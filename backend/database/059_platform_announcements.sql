-- 059 | platform.announcements
-- Owner: platform operations. Super Admin announcement drafts and publication records.
-- Purpose: store platform notices for all companies, one company, or one plan.
-- Source: packages/database/migrations/0023_platform_announcements.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads and writes
-- through service-role functions after platform-admin authentication. Announcements do not
-- store tenant business records, passwords, or tokens. Email delivery is not part of this table.
-- Deployment: 0023 is applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_code text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  kind text NOT NULL,
  audience text NOT NULL,
  tenant_id uuid REFERENCES platform.tenants (id),
  plan_name text REFERENCES platform.plans (name),
  status text NOT NULL DEFAULT 'draft',
  scheduled_at timestamptz,
  published_at timestamptz,
  author text NOT NULL DEFAULT 'Super Admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
