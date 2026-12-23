-- Persist a professional subscription ID on each company commercial record.
-- One company has one subscription. The UUID tenant id remains the primary key and link.
-- Rollback: drop the trigger and assignment function, restore platform_list_tenants from the
-- previously applied definition, then drop platform.tenants.subscription_code and
-- platform.subscription_code_seq.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE SEQUENCE IF NOT EXISTS platform.subscription_code_seq;

ALTER TABLE platform.tenants
  ADD COLUMN IF NOT EXISTS subscription_code text;

CREATE OR REPLACE FUNCTION platform.format_subscription_code(sequence_number bigint)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'SUB-' || lpad(sequence_number::text, 6, '0');
$$;

WITH numbered AS (
  SELECT
    id,
    row_number() OVER (ORDER BY created_at ASC, id ASC) AS n
  FROM platform.tenants
  WHERE subscription_code IS NULL
)
UPDATE platform.tenants AS tenants
SET subscription_code = platform.format_subscription_code(numbered.n)
FROM numbered
WHERE tenants.id = numbered.id
  AND tenants.subscription_code IS NULL;

SELECT setval(
  'platform.subscription_code_seq',
  greatest(
    (SELECT count(*) FROM platform.tenants WHERE subscription_code ~ '^SUB-[0-9]{6,}$'),
    1
  ),
  EXISTS (
    SELECT 1
    FROM platform.tenants
    WHERE subscription_code ~ '^SUB-[0-9]{6,}$'
  )
);

ALTER TABLE platform.tenants
  ALTER COLUMN subscription_code SET NOT NULL;

ALTER TABLE platform.tenants
  DROP CONSTRAINT IF EXISTS tenants_subscription_code_unique;

ALTER TABLE platform.tenants
  ADD CONSTRAINT tenants_subscription_code_unique UNIQUE (subscription_code);

ALTER TABLE platform.tenants
  DROP CONSTRAINT IF EXISTS tenants_subscription_code_check;

ALTER TABLE platform.tenants
  ADD CONSTRAINT tenants_subscription_code_check
  CHECK (subscription_code ~ '^SUB-[0-9]{6,}$');

CREATE OR REPLACE FUNCTION platform.assign_subscription_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  next_number bigint;
BEGIN
  IF NEW.subscription_code IS NOT NULL AND btrim(NEW.subscription_code) <> '' THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  next_number := nextval('platform.subscription_code_seq');
  NEW.subscription_code := platform.format_subscription_code(next_number);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_assign_subscription_code ON platform.tenants;

CREATE TRIGGER tenants_assign_subscription_code
BEFORE INSERT ON platform.tenants
FOR EACH ROW
EXECUTE FUNCTION platform.assign_subscription_code();

REVOKE ALL ON SEQUENCE platform.subscription_code_seq FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.format_subscription_code(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.assign_subscription_code() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.platform_list_tenants()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  has_tenant_code boolean;
  has_industry boolean;
  payload jsonb;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'platform'
      AND table_name = 'tenants'
      AND column_name = 'tenant_code'
  ) INTO has_tenant_code;
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'platform'
      AND table_name = 'tenants'
      AND column_name = 'industry'
  ) INTO has_industry;

  SELECT coalesce(
    jsonb_agg(item ORDER BY created_at DESC),
    '[]'::jsonb
  )
  INTO payload
  FROM (
    SELECT
      tenants.created_at,
      jsonb_strip_nulls(
        jsonb_build_object(
          'id', tenants.id,
          'tenantCode', CASE WHEN has_tenant_code THEN to_jsonb(tenants) ->> 'tenant_code' END,
          'subscriptionCode', tenants.subscription_code,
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
          'industry', CASE WHEN has_industry THEN to_jsonb(tenants) ->> 'industry' END,
          'adminId', admins.id,
          'adminName', admins.name,
          'adminEmail', admins.email
        )
      ) AS item
    FROM platform.tenants AS tenants
    JOIN platform.tenant_admins AS admins ON admins.tenant_id = tenants.id
  ) AS listed;

  RETURN payload;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SEQUENCE platform.subscription_code_seq FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.format_subscription_code(bigint) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.assign_subscription_code() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SEQUENCE platform.subscription_code_seq FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.format_subscription_code(bigint) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION platform.assign_subscription_code() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenants() TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
