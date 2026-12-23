-- 067 | app.tax_invoices
-- Owner: Sales documents / Finance. Tenant-owned issued tax invoices, each linked to one lead.
-- Purpose: One row per issued invoice with a per-tenant unique number (INV-000001), exact-decimal
--   subtotal/tax/total, a derived-payment model (no stored paid flag), and the section details
--   captured by the invoice form. Issued invoices are immutable (trigger guard_issued_documents).
-- Source: packages/database/migrations/0031_tenant_invoicing_e_invoices.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy tax_invoices_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_tax_invoice* RPCs.
-- Deployment: 0031 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.
-- Related change: app.leads gains generated column lead_code ('LD-' || lpad(lead_number, 6, '0')).

CREATE TABLE app.tax_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  invoice_number bigint NOT NULL,
  invoice_code text GENERATED ALWAYS AS ('INV-' || lpad(invoice_number::text, 6, '0')) STORED,
  lead_id uuid NOT NULL,
  customer_name text NOT NULL,
  invoice_date date NOT NULL,
  due_date date,
  currency text NOT NULL DEFAULT 'INR',
  subtotal numeric(14, 2) NOT NULL,
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0,
  total numeric(14, 2) NOT NULL,        -- CHECK total > 0 AND total = subtotal + tax_amount
  status text NOT NULL DEFAULT 'Issued' CHECK (status IN ('Issued', 'Cancelled')),
  notes text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, invoice_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES app.leads (tenant_id, id)
  -- Length, currency, date-order, and details-size CHECK constraints: see migration 0031.
);
