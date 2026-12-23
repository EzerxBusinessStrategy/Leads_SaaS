-- 044 | platform.plans
-- Owner: platform operations. Monthly price catalog used when a tenant is created.
-- Purpose: Dashboard monthly recurring revenue is the sum of these amounts for active tenants.
-- Plan usage limits come from the current Super Admin plan catalog: Starter 5 GB / 2,000 emails,
-- Growth 25 GB / 10,000 emails, Business 100 GB / 50,000 emails. Enterprise stays custom until a
-- contract limit is stored. API limits stay unset until an approved catalog value exists.
-- Source: packages/database/migrations/0003_platform_plan_amounts.sql and
-- packages/database/migrations/0007_platform_tenant_usage.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Amounts are paise. Enterprise is zero until a contract amount is stored on the tenant.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: 0003 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-14.
-- Usage-limit columns from 0007 are written and not yet applied.

CREATE TABLE platform.plans (
  name text PRIMARY KEY,
  monthly_amount_minor integer NOT NULL,
  active boolean NOT NULL DEFAULT true,
  storage_limit_bytes bigint,
  email_limit_monthly integer,
  api_limit_monthly integer
);
