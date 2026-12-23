-- 076 | app.order_trackings
-- Owner: operations. One order per accepted quotation, tracking its fulfilment. An invoice is linked after dispatch or receipt.
-- Related change: migration 0041 adds quotation_id, quotation_code, invoice_send_status and invoice_sent_at, and allows tax_invoice_id to be empty until the invoice is generated.
-- Purpose: records the order (per-tenant number OT-000001), a snapshot of the invoice code, customer, goods summary,
--   addresses, contact, value and currency taken from the database when the order was created, the assignee,
--   delivery provider, tracking reference and remarks, the workflow template/version the stages were copied
--   from, and the derived status (Pending / In Progress / Completed) with started_at / completed_at. Status is
--   derived from the stages by the database; a client never sets it. "Completed" means every applicable stage
--   was recorded Completed or Skipped; it is not independent proof of delivery.
-- Source: packages/database/migrations/0040_tenant_order_tracking.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy order_trackings_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_order_tracking* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Immutability: trigger app.guard_order_trackings() blocks deletes and any change other than assigned_to, courier_name,
--   tracking_number, remarks, status, started_at, completed_at and updated_at. The generated order_code is excluded
--   from the comparison because a BEFORE trigger sees it unset; order_number itself cannot change.
-- Uniqueness: (tenant_id, order_number); (tenant_id, tax_invoice_id) - one order per tax invoice.
-- Links: (tenant_id, tax_invoice_id) -> app.tax_invoices; (tenant_id, lead_id) -> app.leads. Challans, e-way bills,
--   e-invoices and payments are read live through the invoice, not copied.
-- Deployment: migration 0040 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 (verified: table, forced RLS, service-role-only grants, ledger entry); the table holds no rows.

CREATE TABLE app.order_trackings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  order_number bigint NOT NULL,                    -- per tenant, assigned under pg_advisory_xact_lock
  order_code text GENERATED ALWAYS AS ('OT-' || lpad(order_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,                    -- FK (tenant_id, tax_invoice_id) -> app.tax_invoices
  lead_id uuid NOT NULL,                           -- FK (tenant_id, lead_id) -> app.leads
  invoice_code text NOT NULL,                      -- snapshot
  customer_name text NOT NULL,                     -- snapshot
  invoice_date date NOT NULL,                      -- snapshot
  order_date date NOT NULL,
  assigned_to text NOT NULL DEFAULT '',            -- max 120, free text
  contact_person text NOT NULL DEFAULT '',         -- max 160
  contact_mobile text NOT NULL DEFAULT '',         -- max 40
  email text NOT NULL DEFAULT '',                  -- max 254
  billing_address text NOT NULL DEFAULT '',        -- max 500
  shipping_address text NOT NULL DEFAULT '',       -- max 500
  product_details text NOT NULL DEFAULT '',        -- max 1000
  quantity_text text NOT NULL DEFAULT '',          -- max 200
  invoice_value numeric(18, 2) NOT NULL CHECK (invoice_value >= 0),
  currency text NOT NULL,
  courier_name text NOT NULL DEFAULT '',           -- max 160
  tracking_number text NOT NULL DEFAULT '',        -- max 120
  remarks text NOT NULL DEFAULT '',                -- max 2000
  workflow_template text NOT NULL,
  workflow_version integer NOT NULL CHECK (workflow_version >= 1),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
  started_at timestamptz,
  completed_at timestamptz,                        -- set exactly when status is Completed
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_number),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, tax_invoice_id)
);
-- Indexes: (tenant_id, created_at DESC); (tenant_id, status); (tenant_id, lead_id); trigram on order_code,
-- invoice_code and customer_name.