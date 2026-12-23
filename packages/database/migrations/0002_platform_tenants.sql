-- Additive platform records for companies and the tenant administrator created by Super Admin.
-- Rollback: drop the two public functions, then platform.tenant_admins and platform.tenants.
-- The functions run as their owner and are executable only by the Supabase service role.

CREATE SCHEMA IF NOT EXISTS platform;

CREATE TABLE IF NOT EXISTS platform.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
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
  CONSTRAINT tenants_name_unique UNIQUE (name),
  CONSTRAINT tenants_slug_unique UNIQUE (slug),
  CONSTRAINT tenants_status_check CHECK (status IN ('active', 'trial', 'grace', 'provisioning', 'suspended')),
  CONSTRAINT tenants_interval_check CHECK (billing_interval IN ('monthly', 'annual')),
  CONSTRAINT tenants_amount_check CHECK (monthly_amount_minor >= 0),
  CONSTRAINT tenants_email_check CHECK (owner_email = lower(owner_email) AND owner_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

CREATE TABLE IF NOT EXISTS platform.tenant_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  name text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_admins_tenant_unique UNIQUE (tenant_id),
  CONSTRAINT tenant_admins_email_unique UNIQUE (email),
  CONSTRAINT tenant_admins_email_check CHECK (email = lower(email) AND email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

CREATE INDEX IF NOT EXISTS tenants_created_at_idx ON platform.tenants (created_at DESC);
CREATE INDEX IF NOT EXISTS tenants_status_idx ON platform.tenants (status);

ALTER TABLE platform.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_admins FORCE ROW LEVEL SECURITY;

REVOKE ALL ON platform.tenants FROM PUBLIC;
REVOKE ALL ON platform.tenant_admins FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.platform_list_tenants()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', tenants.id,
        'name', tenants.name,
        'slug', tenants.slug,
        'status', tenants.status,
        'planName', tenants.plan_name,
        'billingInterval', tenants.billing_interval,
        'ownerName', tenants.owner_name,
        'ownerEmail', tenants.owner_email,
        'monthlyAmountMinor', tenants.monthly_amount_minor,
        'renewalAt', tenants.renewal_at,
        'createdAt', tenants.created_at,
        'adminId', admins.id,
        'adminName', admins.name,
        'adminEmail', admins.email
      )
      ORDER BY tenants.created_at DESC
    ),
    '[]'::jsonb
  )
  FROM platform.tenants AS tenants
  JOIN platform.tenant_admins AS admins ON admins.tenant_id = tenants.id;
$$;

CREATE OR REPLACE FUNCTION public.platform_create_tenant(
  company_name text,
  workspace_slug text,
  owner_name text,
  owner_email text,
  plan_name text,
  created_by uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  new_tenant uuid;
  new_admin uuid;
  clean_company text := btrim(company_name);
  clean_slug text := btrim(workspace_slug);
  clean_owner text := btrim(owner_name);
  clean_email text := lower(btrim(owner_email));
  clean_plan text := btrim(plan_name);
BEGIN
  IF clean_company IS NULL OR char_length(clean_company) < 1 OR char_length(clean_company) > 100
    OR clean_slug IS NULL OR char_length(clean_slug) < 1 OR char_length(clean_slug) > 80
    OR clean_owner IS NULL OR char_length(clean_owner) < 1 OR char_length(clean_owner) > 100
    OR clean_plan IS NULL OR char_length(clean_plan) < 1 OR char_length(clean_plan) > 80
    OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR created_by IS NULL
  THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.tenants (name, slug, plan_name, owner_name, owner_email, created_by)
  VALUES (clean_company, clean_slug, clean_plan, clean_owner, clean_email, created_by)
  RETURNING id INTO new_tenant;

  INSERT INTO platform.tenant_admins (tenant_id, name, email)
  VALUES (new_tenant, clean_owner, clean_email)
  RETURNING id INTO new_admin;

  RETURN jsonb_build_object(
    'id', new_tenant,
    'adminId', new_admin,
    'name', clean_company,
    'slug', clean_slug,
    'ownerName', clean_owner,
    'ownerEmail', clean_email,
    'planName', clean_plan,
    'status', 'active'
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'tenant_exists' USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenants FROM anon';
    EXECUTE 'REVOKE ALL ON platform.tenant_admins FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenants FROM authenticated';
    EXECUTE 'REVOKE ALL ON platform.tenant_admins FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenants() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
