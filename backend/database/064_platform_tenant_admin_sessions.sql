-- 064 | platform.tenant_admin_sessions
-- Owner: platform operations. Opaque tenant administrator sessions.
-- Purpose: Stores hashed access and refresh tokens for tenant workspace sign-in.
-- Source: packages/database/migrations/0029_tenant_admin_password_login.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: 0029 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.

CREATE TABLE platform.tenant_admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_admin_id uuid NOT NULL REFERENCES platform.tenant_admins (id),
  access_token_hash text NOT NULL,
  refresh_token_hash text NOT NULL,
  access_expires_at timestamptz NOT NULL,
  refresh_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
