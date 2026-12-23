-- Assign a short unique tenant code to every company.
-- The UUID id remains the primary key used by foreign keys and internal routes.
-- Rollback: drop the trigger and assignment function, restore platform_list_tenants,
-- platform_create_tenant, and tenant_admin_session from 0005 and 0004, then drop
-- platform.tenants.tenant_code and platform.tenant_code_seq.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Apply after 0005 because this migration replaces the industry-aware list and create functions.

CREATE SEQUENCE IF NOT EXISTS platform.tenant_code_seq;

ALTER TABLE platform.tenants
  ADD COLUMN IF NOT EXISTS tenant_code text;

CREATE OR REPLACE FUNCTION platform.format_tenant_code(sequence_number bigint)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    CASE
      WHEN left_part < 10000 THEN lpad(left_part::text, 4, '0')
      ELSE left_part::text
    END
    || '27'
    || ones::text
  FROM (
    SELECT
      ((sequence_number - 1) / 9)::bigint AS left_part,
      (((sequence_number - 1) % 9) + 1)::bigint AS ones
  ) AS parts;
$$;

WITH numbered AS (
  SELECT
    id,
    row_number() OVER (ORDER BY created_at ASC, id ASC) AS n
  FROM platform.tenants
  WHERE tenant_code IS NULL
)
UPDATE platform.tenants AS tenants
SET tenant_code = platform.format_tenant_code(numbered.n)
FROM numbered
WHERE tenants.id = numbered.id
  AND tenants.tenant_code IS NULL;

SELECT setval(
  'platform.tenant_code_seq',
  greatest(
    (SELECT count(*) FROM platform.tenants WHERE tenant_code ~ '^[0-9]{4,}27[1-9]$'),
    1
  ),
  EXISTS (
    SELECT 1
    FROM platform.tenants
    WHERE tenant_code ~ '^[0-9]{4,}27[1-9]$'
  )
);

ALTER TABLE platform.tenants
  ALTER COLUMN tenant_code SET NOT NULL;

ALTER TABLE platform.tenants
  DROP CONSTRAINT IF EXISTS tenants_tenant_code_unique;

ALTER TABLE platform.tenants
  ADD CONSTRAINT tenants_tenant_code_unique UNIQUE (tenant_code);

ALTER TABLE platform.tenants
  DROP CONSTRAINT IF EXISTS tenants_tenant_code_check;

ALTER TABLE platform.tenants
  ADD CONSTRAINT tenants_tenant_code_check
  CHECK (tenant_code ~ '^[0-9]{4,}27[1-9]$');

CREATE OR REPLACE FUNCTION platform.assign_tenant_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  next_number bigint;
BEGIN
  IF NEW.tenant_code IS NOT NULL AND btrim(NEW.tenant_code) <> '' THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  next_number := nextval('platform.tenant_code_seq');
  NEW.tenant_code := platform.format_tenant_code(next_number);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_assign_tenant_code ON platform.tenants;

CREATE TRIGGER tenants_assign_tenant_code
BEFORE INSERT ON platform.tenants
FOR EACH ROW
EXECUTE FUNCTION platform.assign_tenant_code();

REVOKE ALL ON SEQUENCE platform.tenant_code_seq FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.format_tenant_code(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.assign_tenant_code() FROM PUBLIC;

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
        'tenantCode', tenants.tenant_code,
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
  new_code text;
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
  RETURNING id, tenant_code INTO new_tenant, new_code;

  INSERT INTO platform.tenant_admins (tenant_id, name, email, auth_user_id, must_change_password)
  VALUES (new_tenant, clean_owner, clean_email, auth_user_id, true)
  RETURNING id INTO new_admin;

  RETURN jsonb_build_object(
    'id', new_tenant,
    'tenantCode', new_code,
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

CREATE OR REPLACE FUNCTION public.tenant_admin_session(auth_user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'tenantId', tenants.id,
    'tenantCode', tenants.tenant_code,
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

REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SEQUENCE platform.tenant_code_seq FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.format_tenant_code(bigint) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.assign_tenant_code() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SEQUENCE platform.tenant_code_seq FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.format_tenant_code(bigint) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.assign_tenant_code() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenants() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_session(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
