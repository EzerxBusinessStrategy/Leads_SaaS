-- 051 | platform.invoice_templates
-- Owner: platform operations. Super Admin invoice layout used when invoices are issued.
-- Purpose: Store logo, header, footer, and invoice prefix for platform subscription invoices.
-- Source: packages/database/migrations/0014_platform_subscription_invoices.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE TABLE platform.invoice_templates (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name text NOT NULL,
  logo_data_url text,
  header_text text NOT NULL DEFAULT '',
  footer_text text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  tax_id text NOT NULL DEFAULT '',
  payment_terms text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  accent_color text NOT NULL DEFAULT '#1d4ed8',
  invoice_prefix text NOT NULL DEFAULT 'INV-',
  updated_at timestamptz NOT NULL DEFAULT now()
);
