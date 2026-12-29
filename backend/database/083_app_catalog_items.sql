-- 083 | app.catalog_items
-- Owner: CRM. Tenant products and services used when preparing proposals.
-- Source: packages/database/migrations/0047_customers_workspace_settings_support.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Money: unit_price is numeric(14, 2). Row-level security is enabled and forced.
-- Accepted quotations: items on an Accepted quotation are written here by
--   packages/database/migrations/0049_customer_directory_from_leads_quotations.sql.
--   Draft and Rejected quotations do not add catalog rows.
-- Deployment: 0047 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-25. 0049 applied
--   on 2026-12-29.

CREATE TABLE app.catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  item_number bigint NOT NULL,
  item_code text GENERATED ALWAYS AS ('CAT-' || lpad(item_number::text, 6, '0')) STORED,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'Product',
  sku text NOT NULL DEFAULT '',
  unit_price numeric(14, 2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'Active',
  description text NOT NULL DEFAULT '',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, item_number),
  UNIQUE (tenant_id, id)
);
