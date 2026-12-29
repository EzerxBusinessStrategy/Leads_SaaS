-- 085 | platform.tenant_users
-- Owner: tenant identity. Company employees created by the tenant administrator.
-- Purpose: Stores employee name, unique email, scrypt password hash, and granted feature paths.
-- Source: packages/database/migrations/0050_tenant_users_signatures_admin.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. Passwords are never stored in plaintext.
-- Deployment: 0050 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE platform.tenant_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  must_change_password boolean NOT NULL DEFAULT false,
  feature_paths jsonb NOT NULL DEFAULT '["/dashboard"]'::jsonb,
  created_by_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_users_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT tenant_users_email_unique UNIQUE (email)
);
