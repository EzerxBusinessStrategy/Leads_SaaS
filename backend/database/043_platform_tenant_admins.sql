-- 043 | platform.tenant_admins
-- Owner: platform operations. One administrator record for each company.
-- Purpose: Tenant administrator created from Super Admin, linked to a sign-in account.
-- Source: packages/database/migrations/0002_platform_tenants.sql
--   and packages/database/migrations/0004_tenant_admin_auth.sql
--   and packages/database/migrations/0029_tenant_admin_password_login.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: 0002 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-11.
-- 0004 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-14.
-- password_hash is defined by 0029 and applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.

CREATE TABLE platform.tenant_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  name text NOT NULL,
  email text NOT NULL,
  auth_user_id uuid UNIQUE,
  must_change_password boolean NOT NULL DEFAULT true,
  password_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
