-- 091 | app.lead_pipeline_stages
-- Owner: CRM configuration. Ordered lead stages for one company.
-- Source: packages/database/migrations/0053_tenant_workspace_customization.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Tenant isolation uses app.current_tenant_id().
-- Deployment: 0053 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.lead_pipeline_stages (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  stages jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
