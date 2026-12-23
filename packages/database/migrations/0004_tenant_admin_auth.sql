-- Link each tenant administrator to a Supabase Auth user and require a password change after the temporary password.
-- Rollback: drop the new session functions, restore platform_create_tenant from 0003, then drop the added columns.

ALTER TABLE platform.tenant_admins
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE,
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT true;

DROP FUNCTION IF EXISTS public.platform_create_tenant(text, text, text, text, text, uuid);

CREATE OR REPLACE FUNCTION public.platform_create_tenant(
  company_name text,
  workspace_slug text,
  owner_name text,
  owner_email text,
  plan_name text,
  created_by uuid,
  auth_user_id uuid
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
BEGIN
  IF clean_company IS NULL OR char_length(clean_company) < 1 OR char_length(clean_company) > 100
    OR clean_slug IS NULL OR char_length(clean_slug) < 1 OR char_length(clean_slug) > 80
    OR clean_owner IS NULL OR char_length(clean_owner) < 1 OR char_length(clean_owner) > 100
    OR clean_plan IS NULL OR char_length(clean_plan) < 1 OR char_length(clean_plan) > 80
    OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR created_by IS NULL
    OR auth_user_id IS NULL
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
    name, slug, plan_name, owner_name, owner_email, created_by, monthly_amount_minor, renewal_at
  )
  VALUES (
    clean_company,
    clean_slug,
    clean_plan,
    clean_owner,
    clean_email,
    created_by,
    plan_amount,
    now() + interval '1 month'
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
    'monthlyAmountMinor', plan_amount
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'tenant_exists' USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_session(auth_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'tenantId', tenants.id,
    'tenantName', tenants.name,
    'slug', tenants.slug,
    'planName', tenants.plan_name,
    'status', tenants.status,
    'adminId', admins.id,
    'adminName', admins.name,
    'adminEmail', admins.email,
    'mustChangePassword', admins.must_change_password
  )
  FROM platform.tenant_admins AS admins
  JOIN platform.tenants AS tenants ON tenants.id = admins.tenant_id
  WHERE admins.auth_user_id = tenant_admin_session.auth_user_id
    AND tenants.status <> 'suspended';
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_password_changed(auth_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  UPDATE platform.tenant_admins
  SET must_change_password = false
  WHERE tenant_admin_password_changed.auth_user_id = tenant_admins.auth_user_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_password_changed(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_password_changed(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_password_changed(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_session(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_password_changed(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
