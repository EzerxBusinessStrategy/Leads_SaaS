-- 092 | app.workspace_templates
-- Owner: organization settings. Quotation, outreach, receipt, and follow-up template text.
-- Source: packages/database/migrations/0053_tenant_workspace_customization.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Tenant isolation uses app.current_tenant_id().
-- Deployment: 0053 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.workspace_templates (
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  template_key text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, template_key)
);
