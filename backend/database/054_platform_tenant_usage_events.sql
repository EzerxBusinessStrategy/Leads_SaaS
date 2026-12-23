-- 054 | platform.tenant_usage_events
-- Owner: platform operations. Immutable current-month usage events for one company.
-- Purpose: Super Admin Usage & Limits shows storage, email, and API tracking with IST times.
-- Source: packages/database/migrations/0016_platform_tenant_usage_events.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.tenant_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  period_start date NOT NULL,
  meter text NOT NULL,
  source text NOT NULL,
  quantity bigint NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
