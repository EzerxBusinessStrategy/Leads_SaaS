-- 042 | platform.tenants
-- Owner: platform operations. Super Admin creates one row per company.
-- Purpose: Company registration used by the platform dashboard.
-- Source: packages/database/migrations/0002_platform_tenants.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads through
-- service-role functions after platform-admin authentication.
-- Deployment: 0002 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-11.
-- Industry column is defined by packages/database/migrations/0005_platform_tenant_industry.sql
-- and is not yet applied to that hosted project.
-- tenant_code is defined by packages/database/migrations/0009_platform_tenant_codes.sql
-- and is not yet applied to that hosted project. The UUID id remains the primary key.
-- subscription_code is defined by packages/database/migrations/0013_platform_subscription_codes.sql
-- and is not yet applied to that hosted project. Each company has one linked subscription ID.
-- locale, timezone and currency (text, defaults en-IN, Asia/Kolkata, INR) are defined by
-- packages/database/migrations/0032_platform_billing_usage_policies.sql, applied on 2026-12-22.
-- The status column is the stored status; the effective status (trial, grace, suspended) is derived
-- from renewal_at and the billing policy by platform.tenant_lifecycle. See 069.

CREATE TABLE platform.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_code text NOT NULL,
  subscription_code text NOT NULL,
  name text NOT NULL,
  slug text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  plan_name text NOT NULL,
  billing_interval text NOT NULL DEFAULT 'monthly',
  owner_name text NOT NULL,
  owner_email text NOT NULL,
  monthly_amount_minor integer NOT NULL DEFAULT 0,
  renewal_at timestamptz,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  industry text,
  CONSTRAINT tenants_tenant_code_unique UNIQUE (tenant_code),
  CONSTRAINT tenants_tenant_code_check CHECK (tenant_code ~ '^[0-9]{4,}27[1-9]$'),
  CONSTRAINT tenants_subscription_code_unique UNIQUE (subscription_code),
  CONSTRAINT tenants_subscription_code_check CHECK (subscription_code ~ '^SUB-[0-9]{6,}$'),
  CONSTRAINT tenants_industry_check CHECK (
    industry IS NULL
    OR (
      industry = btrim(industry)
      AND char_length(industry) BETWEEN 1 AND 80
    )
  )
);
