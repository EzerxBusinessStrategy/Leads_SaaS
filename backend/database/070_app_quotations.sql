-- 070 | app.quotations
-- Owner: sales documents. Tenant quotations tied to a required lead on create.
-- Purpose: Stored quotations with a per-tenant sequential number (QT-000001), customer, subject,
--   document type, dates, currency and optional amounts. Section details (customer, items, terms) are
--   kept as a validated jsonb array of {section, fields:[{label,value}]} (max 40 sections, 200 fields,
--   60 KB). Money is numeric(14,2); the total is entered, not calculated, and items are not summed.
-- Source: packages/database/migrations/0033_tenant_quotations.sql and
--   packages/database/migrations/0045_quotation_drafts.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy quotations_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_quotation_* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Drafts: Save creates status Draft. Draft content may be updated or deleted while status stays Draft
--   and the quotation is not linked to a proforma invoice or order. After Send, content is immutable
--   except for status. Status flow: Draft -> Sent -> Accepted | Rejected. Expired is derived
--   (Draft or Sent past expiry_date) and is never stored; an expired quotation cannot be moved on.
-- Deployment: 0033 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22.
--   0045 is written and not applied.

CREATE TABLE app.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  quotation_number bigint NOT NULL,                -- per tenant, assigned under pg_advisory_xact_lock
  quotation_code text GENERATED ALWAYS AS ('QT-' || lpad(quotation_number::text, 6, '0')) STORED,
  lead_id uuid,                                    -- FK (tenant_id, lead_id) -> app.leads
  customer_name text NOT NULL,
  customer_email text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  document_type text NOT NULL DEFAULT 'Domestic' CHECK (document_type IN ('Domestic', 'Export')),
  quotation_date date NOT NULL,
  expiry_date date NOT NULL,                       -- CHECK expiry_date >= quotation_date
  currency text NOT NULL DEFAULT 'INR',
  subtotal numeric(14, 2),
  tax_amount numeric(14, 2),
  total numeric(14, 2),                            -- CHECK amounts are non-negative
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Sent', 'Accepted', 'Rejected')),
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  owner_ref text NOT NULL DEFAULT '',
  owner_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, quotation_number),
  UNIQUE (tenant_id, id)
);
-- Indexes: (tenant_id, created_at DESC); partial (tenant_id, lead_id); trigram on quotation_code and customer_name.
