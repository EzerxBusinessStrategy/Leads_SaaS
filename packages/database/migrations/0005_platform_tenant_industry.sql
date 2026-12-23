-- Store optional industry metadata on each platform tenant.
-- Rollback: drop platform_update_tenant_industry, restore platform_list_tenants and
-- platform_create_tenant from 0004, then drop platform.tenants.industry.
-- Deployment: not applied. Remote execution requires explicit authorization.

ALTER TABLE platform.tenants
  ADD COLUMN IF NOT EXISTS industry text;

ALTER TABLE platform.tenants
  DROP CONSTRAINT IF EXISTS tenants_industry_check;

ALTER TABLE platform.tenants
  ADD CONSTRAINT tenants_industry_check
  CHECK (
    industry IS NULL
    OR (
      industry = btrim(industry)
      AND char_length(industry) BETWEEN 1 AND 80
    )
  );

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
        'industry', tenants.industry,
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

DROP FUNCTION IF EXISTS public.platform_create_tenant(text, text, text, text, text, uuid, uuid);

CREATE OR REPLACE FUNCTION public.platform_create_tenant(
  company_name text,
  workspace_slug text,
  owner_name text,
  owner_email text,
  plan_name text,
  created_by uuid,
  auth_user_id uuid,
  industry_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  new_tenant uuid;
  new_admin uuid;
  plan_amount integer;
  clean_company text := btrim(company_name);
  clean_slug text := btrim(workspace_slug);
  clean_owner text := btrim(owner_name);
  clean_email text := lower(btrim(owner_email));
  clean_plan text := btrim(plan_name);
  clean_industry text := nullif(btrim(coalesce(industry_name, '')), '');
BEGIN
  IF clean_company IS NULL OR char_length(clean_company) < 1 OR char_length(clean_company) > 100
    OR clean_slug IS NULL OR char_length(clean_slug) < 1 OR char_length(clean_slug) > 80
    OR clean_owner IS NULL OR char_length(clean_owner) < 1 OR char_length(clean_owner) > 100
    OR clean_plan IS NULL OR char_length(clean_plan) < 1 OR char_length(clean_plan) > 80
    OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR created_by IS NULL
    OR auth_user_id IS NULL
    OR (clean_industry IS NOT NULL AND char_length(clean_industry) > 80)
  THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT monthly_amount_minor INTO plan_amount
  FROM platform.plans
  WHERE name = clean_plan AND active;
  IF plan_amount IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.tenants (
    name, slug, plan_name, owner_name, owner_email, created_by, monthly_amount_minor, renewal_at, industry
  )
  VALUES (
    clean_company,
    clean_slug,
    clean_plan,
    clean_owner,
    clean_email,
    created_by,
    plan_amount,
    now() + interval '1 month',
    clean_industry
  )
  RETURNING id INTO new_tenant;

  INSERT INTO platform.tenant_admins (tenant_id, name, email, auth_user_id, must_change_password)
  VALUES (new_tenant, clean_owner, clean_email, auth_user_id, true)
  RETURNING id INTO new_admin;

  RETURN jsonb_build_object(
    'id', new_tenant,
    'adminId', new_admin,
    'name', clean_company,
    'slug', clean_slug,
    'ownerName', clean_owner,
    'ownerEmail', clean_email,
    'planName', clean_plan,
    'status', 'active',
    'monthlyAmountMinor', plan_amount,
    'industry', clean_industry
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'tenant_exists' USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_tenant_industry(
  tenant_id uuid,
  industry text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  clean_industry text := nullif(btrim(coalesce(industry, '')), '');
BEGIN
  IF tenant_id IS NULL OR (clean_industry IS NOT NULL AND char_length(clean_industry) > 80) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  UPDATE platform.tenants
  SET industry = clean_industry
  WHERE id = tenant_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', tenant_id,
    'industry', clean_industry
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_tenant_industry(uuid, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_tenant_industry(uuid, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_tenant_industry(uuid, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_tenant_industry(uuid, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
