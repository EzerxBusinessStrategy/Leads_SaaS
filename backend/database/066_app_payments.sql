-- 066 | app.payments
-- Owner: Finance. Tenant-owned customer payment records (not platform subscription billing).
-- Purpose: One row per payment with per-tenant numbering (PAY-000001), status, exact-decimal amount,
--   and an optional tenant-scoped link to a lead.
-- Source: packages/database/migrations/0030_tenant_leads_payments.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy payments_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_payment* and public.tenant_dashboard_summary RPCs.
-- Deployment: 0030 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.

CREATE TABLE app.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  payment_number bigint NOT NULL,
  name text NOT NULL,
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Pending', 'Received', 'Overdue', 'Cancelled')),
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  lead_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, payment_number),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, lead_id) REFERENCES app.leads (tenant_id, id)
  -- Length and amount CHECK constraints: see migration 0030.
);
