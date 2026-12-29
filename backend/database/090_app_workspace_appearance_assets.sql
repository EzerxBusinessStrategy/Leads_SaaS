-- 090 | app.workspace_appearance_assets
-- Owner: organization settings. Logo, favicon, and background images stored as private bytes.
-- Source: packages/database/migrations/0053_tenant_workspace_customization.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Images are returned only through authenticated API responses.
-- Deployment: 0053 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.workspace_appearance_assets (
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  kind text NOT NULL,
  content_type text NOT NULL,
  image_bytes bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, kind)
);
