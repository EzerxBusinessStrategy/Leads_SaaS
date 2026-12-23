-- 074 | app.delivery_challans
-- Owner: operations. Delivery challans (dispatch documents) linked to issued tax invoices.
-- Purpose: app.delivery_challans records goods dispatched against one Issued tax invoice: per-tenant number
--   (DC-000001), challan date, billing and shipping addresses, contact, dispatch references, the sender
--   ("dispatch from") details, the dispatched items, authorized signatory and notes, plus a snapshot of the
--   tax invoice code and customer. The lead is resolved from the invoice. Status is Created or Cancelled;
--   "Created" means the document was prepared and is not proof of shipment or delivery.
-- Source: packages/database/migrations/0038_tenant_delivery_challans.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy delivery_challans_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_delivery_challan* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Immutability: trigger app.guard_delivery_challans() blocks deletes and any change to a Cancelled row; a
--   Created row can only be cancelled (status, cancelled_at, cancel_reason, updated_at).
-- Partial dispatch: a challan item may carry "invoiceLine" (the invoice's Item N). The quantity dispatched
--   across non-cancelled challans for a line cannot exceed the invoiced quantity (enforced under a row lock on
--   the invoice when the quantity can be read from the invoice).
-- Uniqueness: (tenant_id, challan_number).
-- Links: (tenant_id, tax_invoice_id) -> app.tax_invoices; (tenant_id, lead_id) -> app.leads.
-- Deployment: migration 0038 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 (verified: table, forced RLS,
--   5 RPCs, service-role-only grants, ledger entry); the table holds no rows.

CREATE TABLE app.delivery_challans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  challan_number bigint NOT NULL,                  -- per tenant, assigned under pg_advisory_xact_lock
  challan_code text GENERATED ALWAYS AS ('DC-' || lpad(challan_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,                    -- FK (tenant_id, tax_invoice_id) -> app.tax_invoices
  lead_id uuid NOT NULL,                           -- FK (tenant_id, lead_id) -> app.leads
  invoice_code text NOT NULL,                      -- snapshot of the tax invoice number
  customer_name text NOT NULL,                     -- snapshot
  challan_date date NOT NULL,
  billing_address text NOT NULL DEFAULT '',        -- max 500
  shipping_address text NOT NULL DEFAULT '',       -- max 500
  contact_person text NOT NULL DEFAULT '',         -- max 160
  contact_mobile text NOT NULL DEFAULT '',         -- max 40
  dispatched_through text NOT NULL DEFAULT '',     -- max 160
  destination text NOT NULL DEFAULT '',            -- max 160
  tracking_number text NOT NULL DEFAULT '',        -- max 80
  sender_name text NOT NULL DEFAULT '',            -- max 160
  sender_business_type text NOT NULL DEFAULT '',   -- max 120
  sender_address text NOT NULL DEFAULT '',         -- max 500
  sender_phone text NOT NULL DEFAULT '',           -- max 40
  items jsonb NOT NULL,                            -- array of 1..100 {invoiceLine, orderMemoNumber, date, quantity,
                                                   --   unit, name, deviceNumber, manufacturingDate, warrantyPeriod,
                                                   --   hsnCode}; name required, quantity > 0 (3 decimals)
  signatory_name text NOT NULL DEFAULT '',         -- max 120
  signatory_title text NOT NULL DEFAULT '',        -- max 120
  signature_stamp text NOT NULL DEFAULT '',        -- id of a signature stamp kept in the browser; max 80
  notes text NOT NULL DEFAULT '',                  -- max 2000
  status text NOT NULL DEFAULT 'Created' CHECK (status IN ('Created', 'Cancelled')),
  cancelled_at timestamptz,                        -- set together with cancel_reason (1..300) when Cancelled
  cancel_reason text,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, challan_number),
  UNIQUE (tenant_id, id)
);
-- Indexes: (tenant_id, created_at DESC); (tenant_id, tax_invoice_id); (tenant_id, lead_id); trigram on
-- challan_code and invoice_code.
