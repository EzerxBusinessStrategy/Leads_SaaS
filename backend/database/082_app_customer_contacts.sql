-- 082 | app.customer_contacts
-- Owner: CRM. Tenant contacts, optionally linked to a customer account in the same tenant.
-- Source: packages/database/migrations/0047_customers_workspace_settings_support.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. Tenant-aware foreign key (tenant_id, account_id).
-- Directory: GET customers also lists the person on each non-deleted lead as contact LC-. Those
--   rows are a read of leads, not extra customer_contacts inserts. Source:
--   packages/database/migrations/0049_customer_directory_from_leads_quotations.sql
-- Deployment: 0047 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-25. Contact account lookup corrected by 0048.
--   0049 applied on 2026-12-29.

CREATE TABLE app.customer_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  contact_number bigint NOT NULL,
  contact_code text GENERATED ALWAYS AS ('CTC-' || lpad(contact_number::text, 6, '0')) STORED,
  account_id uuid,
  first_name text NOT NULL,
  last_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Active',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, contact_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES app.customer_accounts (tenant_id, id)
);
