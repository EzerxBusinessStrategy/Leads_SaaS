-- 073 | app.e_waybills
-- Owner: operations. E-way bill registrations linked to issued tax invoices.
-- Purpose: app.e_waybills records an e-way bill that the company generated on the GST portal (no government
--   gateway is connected): per-tenant number (EW-000001), the 12-digit e-way bill number, date and validity,
--   transport mode, vehicle, transporter, route, notes, and a snapshot of the tax invoice code, lead,
--   customer, total (numeric(14,2)) and currency taken from the database. Status is Active or Cancelled;
--   Expired is derived from valid_until at read time.
-- Source: packages/database/migrations/0036_tenant_e_waybills.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy e_waybills_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_e_waybill* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Immutability: trigger app.guard_e_waybills() blocks deletes and any change to a Cancelled row; while Active
--   only status/cancellation columns, transport_mode, vehicle_number, transporter_name, transporter_id,
--   valid_until, notes and updated_at may change.
-- Uniqueness: (tenant_id, e_waybill_number), (tenant_id, ewb_number), and one Active row per
--   (tenant_id, tax_invoice_id).
-- Links: (tenant_id, tax_invoice_id) -> app.tax_invoices; (tenant_id, lead_id) -> app.leads.
-- Deployment: 0036 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22.

CREATE TABLE app.e_waybills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  e_waybill_number bigint NOT NULL,                -- per tenant, assigned under pg_advisory_xact_lock
  e_waybill_code text GENERATED ALWAYS AS ('EW-' || lpad(e_waybill_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,                    -- FK (tenant_id, tax_invoice_id) -> app.tax_invoices
  lead_id uuid NOT NULL,                           -- FK (tenant_id, lead_id) -> app.leads
  invoice_code text NOT NULL,                      -- snapshot of the tax invoice number
  customer_name text NOT NULL,                     -- snapshot
  total numeric(14, 2) NOT NULL,                   -- snapshot, > 0
  currency text NOT NULL,                          -- snapshot, ^[A-Z]{3}$
  ewb_number text NOT NULL,                        -- ^[0-9]{12}$, unique per tenant
  ewb_date date NOT NULL,
  valid_until date,                                -- >= ewb_date when present
  transport_mode text NOT NULL DEFAULT 'Road',     -- Road | Rail | Air | Ship
  vehicle_number text,                             -- ^[A-Z0-9]{4,20}$
  transporter_name text NOT NULL DEFAULT '',       -- max 160
  transporter_id text,                             -- 15-character GSTIN
  distance_km integer,                             -- 1..4000
  from_place text NOT NULL DEFAULT '',             -- max 160
  from_pincode text,                               -- ^[1-9][0-9]{5}$
  to_place text NOT NULL DEFAULT '',               -- max 160
  to_pincode text,                                 -- same rule
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Cancelled')),
  notes text NOT NULL DEFAULT '',                  -- max 2000
  cancelled_at timestamptz,                        -- set together with cancel_reason (1..300) when Cancelled
  cancel_reason text,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, e_waybill_number),
  UNIQUE (tenant_id, ewb_number),
  UNIQUE (tenant_id, id)
);
-- Indexes: partial unique (tenant_id, tax_invoice_id) WHERE status = 'Active'; (tenant_id, created_at DESC);
-- (tenant_id, lead_id); trigram on e_waybill_code, ewb_number and invoice_code.