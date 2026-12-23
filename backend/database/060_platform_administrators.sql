-- 060 | platform.administrators
-- Owner: platform administration. Internal Super Admin operator directory and roles.
-- Purpose: store platform administrators separately from tenant employees.
-- Source: packages/database/migrations/0024_platform_administrators.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads and writes
-- through service-role functions after platform-admin authentication. Administrators do not
-- store tenant business records, passwords, or tokens. MFA status is read from Auth factors.
-- Deployment: 0024 is applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.administrators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  administrator_code text NOT NULL,
  auth_user_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  status text NOT NULL DEFAULT 'invited',
  must_change_password boolean NOT NULL DEFAULT true,
  invited_by uuid,
  invited_at timestamptz,
  activated_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
