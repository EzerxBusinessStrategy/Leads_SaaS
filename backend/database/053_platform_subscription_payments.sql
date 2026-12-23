-- 053 | platform.subscription_payments
-- Owner: platform operations. One current settlement record per platform invoice.
-- Purpose: Super Admin Payments & Refunds directory. Not tenant customer payments.
-- Source: packages/database/migrations/0015_platform_subscription_payments.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE TABLE platform.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_code text NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  tenant_code text,
  subscription_code text NOT NULL,
  company_name text NOT NULL,
  invoice_number text NOT NULL,
  provider text NOT NULL DEFAULT 'Platform billing',
  provider_reference text NOT NULL,
  amount_minor integer NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL,
  occurred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_payments_code_unique UNIQUE (payment_code),
  CONSTRAINT subscription_payments_invoice_unique UNIQUE (invoice_number)
);
