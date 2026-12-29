-- 086 | app.signature_stamps
-- Owner: tenant administration. PNG signature stamps used on company PDFs.
-- Purpose: Stores stamp label, file name, PNG bytes, and the company default stamp.
-- Source: packages/database/migrations/0050_tenant_users_signatures_admin.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Tenant isolation uses app.current_tenant_id().
-- Image bytes are returned only through authenticated API responses, not public URLs.
-- Deployment: 0050 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.signature_stamps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  label text NOT NULL,
  file_name text NOT NULL,
  png_bytes bytea NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_by_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT signature_stamps_tenant_id_unique UNIQUE (tenant_id, id)
);
