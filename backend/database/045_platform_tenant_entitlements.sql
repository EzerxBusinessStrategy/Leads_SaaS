-- 045 | platform.tenant_entitlements
-- Owner: platform operations. Super Admin stores workspace module and page grants per company.
-- Purpose: Company Entitlements reads and updates these grants. The matching tenant workspace
-- reads the same grants for that signed-in company.
-- Source: packages/database/migrations/0006_platform_tenant_entitlements.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads through
-- service-role functions after platform-admin or tenant-admin authentication.
-- Deployment: 0006 is written and not yet applied to Supabase project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.tenant_entitlements (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  module_ids text[] NOT NULL,
  feature_paths text[] NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
