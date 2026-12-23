-- Super Admin plan catalog list/create/update/delete for platform.plans.
-- Rollback: drop the four public.platform_*_plan* functions below.
-- Deployment: requires explicit authorization before remote apply.
-- Uses existing platform.plans columns only: name, monthly_amount_minor, active.
-- Delete is refused while any platform.tenants.plan_name still references the plan.

CREATE OR REPLACE FUNCTION public.platform_list_plans()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, public, pg_temp
AS $$
DECLARE
  payload jsonb;
BEGIN
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'name', plans.name,
        'monthlyAmountMinor', plans.monthly_amount_minor,
        'active', plans.active,
        'tenantCount', (
          SELECT count(*)::integer
          FROM platform.tenants AS tenants
          WHERE tenants.plan_name = plans.name
        )
      )
      ORDER BY plans.monthly_amount_minor ASC, plans.name ASC
    ),
    '[]'::jsonb
  )
  INTO payload
  FROM platform.plans AS plans;

  RETURN payload;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_create_plan(
  plan_name text,
  monthly_amount_minor integer,
  is_active boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, public, pg_temp
AS $$
DECLARE
  clean_name text := btrim(plan_name);
  payload jsonb;
BEGIN
  IF clean_name IS NULL
    OR char_length(clean_name) < 1
    OR char_length(clean_name) > 80
    OR monthly_amount_minor IS NULL
    OR monthly_amount_minor < 0
    OR is_active IS NULL
  THEN
    RAISE EXCEPTION 'invalid_plan' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.plans (name, monthly_amount_minor, active)
  VALUES (clean_name, monthly_amount_minor, is_active)
  RETURNING jsonb_build_object(
    'name', name,
    'monthlyAmountMinor', monthly_amount_minor,
    'active', active,
    'tenantCount', 0
  )
  INTO payload;

  RETURN payload;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'plan_exists' USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_plan(
  plan_name text,
  monthly_amount_minor integer,
  is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, public, pg_temp
AS $$
DECLARE
  clean_name text := btrim(plan_name);
  payload jsonb;
BEGIN
  IF clean_name IS NULL
    OR char_length(clean_name) < 1
    OR char_length(clean_name) > 80
    OR monthly_amount_minor IS NULL
    OR monthly_amount_minor < 0
    OR is_active IS NULL
  THEN
    RAISE EXCEPTION 'invalid_plan' USING ERRCODE = '22023';
  END IF;

  UPDATE platform.plans AS plans
  SET
    monthly_amount_minor = platform_update_plan.monthly_amount_minor,
    active = is_active
  WHERE plans.name = clean_name
  RETURNING jsonb_build_object(
    'name', plans.name,
    'monthlyAmountMinor', plans.monthly_amount_minor,
    'active', plans.active,
    'tenantCount', (
      SELECT count(*)::integer
      FROM platform.tenants AS tenants
      WHERE tenants.plan_name = plans.name
    )
  )
  INTO payload;

  IF payload IS NULL THEN
    RAISE EXCEPTION 'plan_not_found' USING ERRCODE = 'P0002';
  END IF;

  RETURN payload;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_delete_plan(plan_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, public, pg_temp
AS $$
DECLARE
  clean_name text := btrim(plan_name);
  tenants_on_plan integer;
  payload jsonb;
BEGIN
  IF clean_name IS NULL OR char_length(clean_name) < 1 OR char_length(clean_name) > 80 THEN
    RAISE EXCEPTION 'invalid_plan' USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::integer
  INTO tenants_on_plan
  FROM platform.tenants AS tenants
  WHERE tenants.plan_name = clean_name;

  IF tenants_on_plan > 0 THEN
    RAISE EXCEPTION 'plan_in_use' USING ERRCODE = '23503';
  END IF;

  DELETE FROM platform.plans AS plans
  WHERE plans.name = clean_name
  RETURNING jsonb_build_object(
    'name', plans.name,
    'monthlyAmountMinor', plans.monthly_amount_minor,
    'active', plans.active,
    'tenantCount', 0
  )
  INTO payload;

  IF payload IS NULL THEN
    RAISE EXCEPTION 'plan_not_found' USING ERRCODE = 'P0002';
  END IF;

  RETURN payload;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_plans() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_plan(text, integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_plan(text, integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_delete_plan(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_plans() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_plan(text, integer, boolean) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_plan(text, integer, boolean) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_delete_plan(text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_plans() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_plan(text, integer, boolean) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_plan(text, integer, boolean) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_delete_plan(text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_plans() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_plan(text, integer, boolean) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_plan(text, integer, boolean) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_delete_plan(text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
