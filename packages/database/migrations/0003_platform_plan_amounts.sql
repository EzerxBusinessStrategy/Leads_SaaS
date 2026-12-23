-- Store the monthly plan amount on each tenant so dashboard revenue is calculated from tenant records.
-- Rollback: restore the previous platform_create_tenant function from 0002, then drop platform.plans.
-- Existing tenants are updated from the plan catalog. Enterprise stays at zero until a contract amount is stored.

CREATE TABLE IF NOT EXISTS platform.plans (
  name text PRIMARY KEY,
  monthly_amount_minor integer NOT NULL,
  active boolean NOT NULL DEFAULT true,
  CONSTRAINT plans_amount_check CHECK (monthly_amount_minor >= 0)
);

INSERT INTO platform.plans (name, monthly_amount_minor)
VALUES
  ('Starter', 149900),
  ('Growth', 499900),
  ('Business', 1299900),
  ('Enterprise', 0)
ON CONFLICT (name) DO UPDATE SET monthly_amount_minor = EXCLUDED.monthly_amount_minor;

ALTER TABLE platform.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.plans FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.plans FROM PUBLIC;

UPDATE platform.tenants AS tenants
SET
  monthly_amount_minor = plans.monthly_amount_minor,
  renewal_at = COALESCE(
    tenants.renewal_at,
    tenants.created_at + CASE
      WHEN tenants.billing_interval = 'annual' THEN interval '1 year'
      ELSE interval '1 month'
    END
  )
FROM platform.plans AS plans
WHERE tenants.plan_name = plans.name;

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
    'status', 'active',
    'monthlyAmountMinor', plan_amount
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'tenant_exists' USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.plans FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.plans FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
