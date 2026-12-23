-- 068 | app.e_invoices
-- Owner: Operations. Tenant-owned e-invoice registrations for issued tax invoices.
-- Purpose: One registration per tax invoice (partial unique index on active rows), with a per-tenant
--   unique number (EI-000001), a snapshot of the invoice (code, customer, total, currency), optional
--   IRN and acknowledgement details, and cancellation history. Payment status is derived from
--   Received payments linked to the tax invoice (app.payments.tax_invoice_id), never stored here.
-- Source: packages/database/migrations/0031_tenant_invoicing_e_invoices.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy e_invoices_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_e_invoice* RPCs.
-- Deployment: 0031 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.
-- Related change: app.payments (066) gains nullable tax_invoice_id with a tenant-aware foreign key.
--   No file attachments are stored: the backend has no tenant file storage yet.

CREATE TABLE app.e_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  e_invoice_number bigint NOT NULL,
  e_invoice_code text GENERATED ALWAYS AS ('EI-' || lpad(e_invoice_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  invoice_code text NOT NULL,
  customer_name text NOT NULL,
  total numeric(14, 2) NOT NULL,
  currency text NOT NULL,
  irn text,                              -- CHECK 64 lowercase hex characters when present
  ack_number text,
  ack_date date,
  status text NOT NULL DEFAULT 'Registered' CHECK (status IN ('Registered', 'Cancelled')),
  notes text NOT NULL DEFAULT '',
  cancelled_at timestamptz,
  cancel_reason text,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, e_invoice_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, tax_invoice_id) REFERENCES app.tax_invoices (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES app.leads (tenant_id, id)
  -- Cancellation-pair and length CHECK constraints: see migration 0031.
);

-- One active registration per tax invoice; an IRN may be active only once per tenant.
CREATE UNIQUE INDEX e_invoices_one_active_per_invoice
  ON app.e_invoices (tenant_id, tax_invoice_id) WHERE status = 'Registered';
CREATE UNIQUE INDEX e_invoices_active_irn_unique
  ON app.e_invoices (tenant_id, irn) WHERE irn IS NOT NULL AND status = 'Registered';
