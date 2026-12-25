-- 080 | app.credit_notes
-- Owner: Sales documents / Finance. Tenant-owned issued credit notes that correct an issued tax invoice.
-- Purpose: One row per issued credit note with a per-tenant unique number (CN-000001), linked to one
--   tax invoice and its lead. Customer, currency and invoice total are snapshotted from the invoice.
--   Money is numeric(14,2). Issued credit notes are immutable and cannot be deleted.
-- Source: packages/database/migrations/0046_tenant_credit_notes.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy credit_notes_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_credit_note* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Immutability: trigger app.guard_credit_notes() blocks deletes and any update. Status is Issued only.
-- Amounts: amount > 0. Sum of Issued credit notes for one invoice cannot exceed that invoice total.
--   Payment status remains derived from Received payments (ADR-006); credit notes do not yet change outstanding.
-- Links: (tenant_id, tax_invoice_id) -> app.tax_invoices and (tenant_id, lead_id) -> app.leads.
-- Deployment: 0046 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 (verified: table, forced RLS,
--   service-role-only grants). The table holds issued credit note `CN-000001`.

CREATE TABLE app.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  credit_note_number bigint NOT NULL,              -- per tenant, assigned under pg_advisory_xact_lock
  credit_note_code text GENERATED ALWAYS AS ('CN-' || lpad(credit_note_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,                    -- FK (tenant_id, tax_invoice_id) -> app.tax_invoices
  lead_id uuid NOT NULL,                           -- FK (tenant_id, lead_id) -> app.leads
  invoice_code text NOT NULL,                      -- snapshot of the tax invoice number
  customer_name text NOT NULL,
  credit_note_date date NOT NULL,
  currency text NOT NULL,
  invoice_total numeric(14, 2) NOT NULL,
  amount numeric(14, 2) NOT NULL,                  -- CHECK amount > 0
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'Issued' CHECK (status = 'Issued'),
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, credit_note_number),
  UNIQUE (tenant_id, id)
);
-- Indexes: (tenant_id, created_at DESC); (tenant_id, tax_invoice_id); (tenant_id, lead_id);
--   trigram on credit_note_code, invoice_code and customer_name.
