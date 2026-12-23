-- 079 | app.order_invoice_settings
-- Owner: operations. Per-company switch for automatic tax invoice generation after an order is received.
-- Purpose: stores whether completing the receipt stage generates the invoice. Default is off.
-- Source: packages/database/migrations/0041_order_from_quotation.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy order_invoice_settings_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_order_invoice_settings_* RPCs.
-- Deployment: migration 0041 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23.

CREATE TABLE app.order_invoice_settings (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  auto_generate boolean NOT NULL DEFAULT false,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
