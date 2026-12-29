-- 081 | app.customer_accounts
-- Owner: CRM. Tenant customer accounts shown in Customers > Accounts.
-- Source: packages/database/migrations/0047_customers_workspace_settings_support.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Access is through service-role tenant_customer* RPCs.
-- Directory: GET customers also lists non-deleted app.leads as accounts (code LD-). Those rows
--   are a read of leads, not extra customer_accounts inserts. Source:
--   packages/database/migrations/0049_customer_directory_from_leads_quotations.sql
-- Deployment: 0047 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-25. 0049 applied
--   on 2026-12-29.

CREATE TABLE app.customer_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  account_number bigint NOT NULL,
  account_code text GENERATED ALWAYS AS ('ACC-' || lpad(account_number::text, 6, '0')) STORED,
  name text NOT NULL,
  industry text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  country_iso text NOT NULL DEFAULT 'IN',
  status text NOT NULL DEFAULT 'Active',
  notes text NOT NULL DEFAULT '',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, account_number),
  UNIQUE (tenant_id, id)
);
