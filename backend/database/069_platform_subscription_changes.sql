-- 069 | platform.subscription_changes
-- Owner: platform operations. Super Admin records renewals and plan changes per company.
-- Purpose: Append-only history of subscription renewals and plan changes with the proration that the
--   platform billing policy produced (none or daily), so billing history can show what was applied.
--   Amounts are integer minor units; net_minor = charge_minor - credit_minor (CHECK). The amount is
--   recorded for review only; platform invoices and payments are still derived from the tenant row.
-- Source: packages/database/migrations/0032_platform_billing_usage_policies.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. Access is only through service-role
--   public.platform_* RPCs after platform-admin authentication.
-- Deployment: 0032 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22.
-- Related change: platform.tenants (042) gains locale, timezone and currency (defaults en-IN,
--   Asia/Kolkata, INR). Effective status (trial, grace, suspended) is derived from renewal_at and the
--   platform billing policy at read time; the stored status is not rewritten by a timer.

CREATE TABLE platform.subscription_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  kind text NOT NULL CHECK (kind IN ('renewal', 'plan_change')),
  from_plan text,
  to_plan text,
  proration_mode text NOT NULL DEFAULT 'none' CHECK (proration_mode IN ('none', 'daily')),
  prorated boolean NOT NULL DEFAULT false,
  period_days integer,
  remaining_days integer,
  credit_minor bigint NOT NULL DEFAULT 0,
  charge_minor bigint NOT NULL DEFAULT 0,
  net_minor bigint NOT NULL DEFAULT 0,        -- CHECK net_minor = charge_minor - credit_minor
  renewal_before timestamptz,
  renewal_after timestamptz,
  actor text NOT NULL DEFAULT '',             -- CHECK length <= 120
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Index: (tenant_id, created_at DESC)