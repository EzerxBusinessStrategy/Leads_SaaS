-- 089 | app.workspace_appearance
-- Owner: organization settings. One theme record per tenant.
-- Source: packages/database/migrations/0053_tenant_workspace_customization.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Tenant isolation uses app.current_tenant_id().
-- Deployment: 0053 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.workspace_appearance (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  appearance jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
