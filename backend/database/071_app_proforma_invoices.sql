-- 071 | app.proforma_invoices
-- Owner: sales documents. Tenant proforma invoices tied to a required lead and quotation on create.
-- Purpose: Stored proforma invoices with a per-tenant sequential number (PI-000001), customer, subject,
--   document type, date, currency and optional amounts. Section details (references, items, terms, company,
--   bank, signatory) are kept as a validated jsonb array of {section, fields:[{label,value}]} (max 40
--   sections, 200 fields, 60 KB). Money is numeric(14,2); the total is entered, not calculated.
-- Source: packages/database/migrations/0034_tenant_proforma_invoices.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy proforma_invoices_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_proforma* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Immutability: trigger app.guard_proforma_invoices() blocks deletes and any update except status/updated_at.
--   Status flow: Draft -> Issued -> Cancelled, or Draft -> Cancelled. Cancelled is final.
-- Links: (tenant_id, lead_id) -> app.leads and (tenant_id, quotation_id) -> app.quotations. A quotation link
--   without a lead inherits the quotation's lead; a different lead is refused; rejected quotations are refused.
-- Deployment: 0034 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22.

CREATE TABLE app.proforma_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  proforma_number bigint NOT NULL,                 -- per tenant, assigned under pg_advisory_xact_lock
  proforma_code text GENERATED ALWAYS AS ('PI-' || lpad(proforma_number::text, 6, '0')) STORED,
  lead_id uuid,                                    -- FK (tenant_id, lead_id) -> app.leads
  quotation_id uuid,                               -- FK (tenant_id, quotation_id) -> app.quotations
  customer_name text NOT NULL,
  customer_email text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  document_type text NOT NULL DEFAULT 'Domestic' CHECK (document_type IN ('Domestic', 'Export')),
  proforma_date date NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  subtotal numeric(14, 2),
  tax_amount numeric(14, 2),
  total numeric(14, 2),                            -- CHECK total = subtotal + tax_amount, > 0
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Issued', 'Cancelled')),
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, proforma_number),
  UNIQUE (tenant_id, id)
);
-- Indexes: (tenant_id, created_at DESC); partial (tenant_id, lead_id); partial (tenant_id, quotation_id);
--   trigram on proforma_code and customer_name.