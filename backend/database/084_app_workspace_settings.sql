-- 084 | app.workspace_settings
-- Owner: organization settings. One row per tenant for display name, business email, region, and currency.
-- Source: packages/database/migrations/0047_customers_workspace_settings_support.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Company legal name stays on platform.tenants.
-- Deployment: 0047 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-25.

CREATE TABLE app.workspace_settings (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  display_name text NOT NULL DEFAULT '',
  organization_email text NOT NULL DEFAULT '',
  organization_region text NOT NULL DEFAULT 'India',
  currency text NOT NULL DEFAULT 'INR',
  updated_at timestamptz NOT NULL DEFAULT now()
);
