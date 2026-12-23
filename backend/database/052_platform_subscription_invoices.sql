-- 052 | platform.subscription_invoices
-- Owner: platform operations. One current platform invoice per subscribing company.
-- Purpose: Issued SaaS invoice snapshots for Super Admin Billing & Invoices.
-- Source: packages/database/migrations/0014_platform_subscription_invoices.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- These are platform subscription invoices, not tenant customer tax invoices.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE TABLE platform.subscription_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  tenant_code text,
  subscription_code text NOT NULL,
  company_name text NOT NULL,
  owner_name text NOT NULL,
  owner_email text NOT NULL,
  admin_email text NOT NULL,
  plan_name text NOT NULL,
  billing_interval text NOT NULL,
  amount_minor integer NOT NULL,
  paid_minor integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  period_start timestamptz NOT NULL,
  period_end timestamptz,
  due_at timestamptz,
  status text NOT NULL,
  template_snapshot jsonb NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  last_sent_at timestamptz,
  last_sent_to text,
  CONSTRAINT subscription_invoices_number_unique UNIQUE (invoice_number),
  CONSTRAINT subscription_invoices_tenant_unique UNIQUE (tenant_id)
);
