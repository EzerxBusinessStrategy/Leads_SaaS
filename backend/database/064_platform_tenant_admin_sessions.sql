-- 064 | platform.tenant_admin_sessions
-- Owner: platform operations. Opaque tenant workspace sessions.
-- Purpose: Stores hashed access and refresh tokens for the company administrator or an employee.
-- Source: packages/database/migrations/0029_tenant_admin_password_login.sql and
-- packages/database/migrations/0050_tenant_users_signatures_admin.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Each row belongs to exactly one principal: tenant_admin_id or tenant_user_id.
-- Deployment: 0029 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.
-- 0050 employee session columns applied on 2026-12-29.

CREATE TABLE platform.tenant_admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_admin_id uuid REFERENCES platform.tenant_admins (id),
  tenant_user_id uuid REFERENCES platform.tenant_users (id),
  access_token_hash text NOT NULL,
  refresh_token_hash text NOT NULL,
  access_expires_at timestamptz NOT NULL,
  refresh_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
