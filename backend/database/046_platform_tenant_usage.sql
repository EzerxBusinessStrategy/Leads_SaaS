-- 046 | platform.tenant_usage
-- Owner: platform operations. Super Admin reads metered storage, email, and API usage per company.
-- Purpose: Company Usage & Limits and the usage directory show the current IST-month totals for
-- that tenant against the plan limits stored on platform.plans.
-- Source: packages/database/migrations/0007_platform_tenant_usage.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads and increments
-- through service-role functions after platform-admin or tenant-admin authentication.
-- Deployment: 0007 is applied on hosted project dsrkpowffwtmfcwelkwa. Collection jobs are 0017.

CREATE TABLE platform.tenant_usage (
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  period_start date NOT NULL,
  api_requests bigint NOT NULL DEFAULT 0,
  emails_sent bigint NOT NULL DEFAULT 0,
  storage_bytes bigint NOT NULL DEFAULT 0,
  storage_measured_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, period_start)
);
