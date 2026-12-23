-- Meter per-tenant storage, email, and API usage for the current IST month.
-- Rollback: drop the functions and trigger, then platform.tenant_usage, then the plan limit columns.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Independent of 0005 and 0006. Storage measurement includes entitlements and storage objects only when those relations exist.

ALTER TABLE platform.plans
  ADD COLUMN IF NOT EXISTS storage_limit_bytes bigint,
  ADD COLUMN IF NOT EXISTS email_limit_monthly integer,
  ADD COLUMN IF NOT EXISTS api_limit_monthly integer;

ALTER TABLE platform.plans
  DROP CONSTRAINT IF EXISTS plans_storage_limit_check,
  DROP CONSTRAINT IF EXISTS plans_email_limit_check,
  DROP CONSTRAINT IF EXISTS plans_api_limit_check;

ALTER TABLE platform.plans
  ADD CONSTRAINT plans_storage_limit_check CHECK (storage_limit_bytes IS NULL OR storage_limit_bytes >= 0),
  ADD CONSTRAINT plans_email_limit_check CHECK (email_limit_monthly IS NULL OR email_limit_monthly >= 0),
  ADD CONSTRAINT plans_api_limit_check CHECK (api_limit_monthly IS NULL OR api_limit_monthly >= 0);

UPDATE platform.plans
SET
  storage_limit_bytes = CASE name
    WHEN 'Starter' THEN 5::bigint * 1024 * 1024 * 1024
    WHEN 'Growth' THEN 25::bigint * 1024 * 1024 * 1024
    WHEN 'Business' THEN 100::bigint * 1024 * 1024 * 1024
    ELSE NULL
  END,
  email_limit_monthly = CASE name
    WHEN 'Starter' THEN 2000
    WHEN 'Growth' THEN 10000
    WHEN 'Business' THEN 50000
    ELSE NULL
  END,
  api_limit_monthly = NULL
WHERE name IN ('Starter', 'Growth', 'Business', 'Enterprise');

CREATE TABLE IF NOT EXISTS platform.tenant_usage (
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  period_start date NOT NULL,
  api_requests bigint NOT NULL DEFAULT 0,
  emails_sent bigint NOT NULL DEFAULT 0,
  storage_bytes bigint NOT NULL DEFAULT 0,
  storage_measured_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, period_start),
  CONSTRAINT tenant_usage_api_check CHECK (api_requests >= 0),
  CONSTRAINT tenant_usage_email_check CHECK (emails_sent >= 0),
  CONSTRAINT tenant_usage_storage_check CHECK (storage_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS tenant_usage_period_idx ON platform.tenant_usage (period_start DESC);

ALTER TABLE platform.tenant_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_usage FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.tenant_usage FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.current_usage_period_start()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT date_trunc('month', timezone('Asia/Kolkata', now()))::date;
$$;

CREATE OR REPLACE FUNCTION platform.measure_tenant_storage_bytes(target_tenant uuid)
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_slug text;
  measured bigint := 0;
  extra bigint := 0;
BEGIN
  SELECT tenants.slug INTO tenant_slug FROM platform.tenants AS tenants WHERE tenants.id = target_tenant;
  IF tenant_slug IS NULL THEN
    RETURN 0;
  END IF;

  SELECT coalesce(pg_column_size(tenants), 0)
  INTO measured
  FROM platform.tenants AS tenants
  WHERE tenants.id = target_tenant;

  SELECT measured + coalesce(sum(pg_column_size(admins)), 0)
  INTO measured
  FROM platform.tenant_admins AS admins
  WHERE admins.tenant_id = target_tenant;

  IF to_regclass('platform.tenant_entitlements') IS NOT NULL THEN
    EXECUTE
      'SELECT coalesce(sum(pg_column_size(grants)), 0) FROM platform.tenant_entitlements AS grants WHERE grants.tenant_id = $1'
      INTO extra
      USING target_tenant;
    measured := measured + coalesce(extra, 0);
  END IF;

  IF to_regclass('storage.objects') IS NOT NULL THEN
    EXECUTE
      $sql$
        SELECT coalesce(sum(
          CASE
            WHEN objects.metadata ? 'size' AND (objects.metadata->>'size') ~ '^[0-9]+$'
              THEN (objects.metadata->>'size')::bigint
            ELSE 0
          END
        ), 0)
        FROM storage.objects AS objects
        WHERE objects.name = $1
           OR objects.name LIKE $1 || '/%'
           OR objects.name = $2
           OR objects.name LIKE $2 || '/%'
           OR objects.name = 'tenants/' || $1
           OR objects.name LIKE 'tenants/' || $1 || '/%'
      $sql$
      INTO extra
      USING target_tenant::text, tenant_slug;
    measured := measured + coalesce(extra, 0);
  END IF;

  RETURN measured;
END;
$$;

CREATE OR REPLACE FUNCTION platform.ensure_tenant_usage_row(target_tenant uuid)
RETURNS platform.tenant_usage
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  period date := platform.current_usage_period_start();
  usage_row platform.tenant_usage%ROWTYPE;
  measured bigint;
BEGIN
  INSERT INTO platform.tenant_usage (tenant_id, period_start)
  VALUES (target_tenant, period)
  ON CONFLICT (tenant_id, period_start) DO NOTHING;

  measured := platform.measure_tenant_storage_bytes(target_tenant);

  UPDATE platform.tenant_usage
  SET storage_bytes = measured,
      storage_measured_at = now(),
      updated_at = now()
  WHERE tenant_id = target_tenant AND period_start = period
  RETURNING * INTO usage_row;

  RETURN usage_row;
END;
$$;

CREATE OR REPLACE FUNCTION platform.tenant_usage_payload(target_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  plan_row platform.plans%ROWTYPE;
  usage_row platform.tenant_usage%ROWTYPE;
  storage_exceeded boolean;
  email_exceeded boolean;
  api_exceeded boolean;
  alert_label text := 'Within limit';
BEGIN
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = target_tenant;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO plan_row FROM platform.plans WHERE name = tenant_row.plan_name;
  usage_row := platform.ensure_tenant_usage_row(tenant_row.id);

  storage_exceeded := plan_row.storage_limit_bytes IS NOT NULL
    AND usage_row.storage_bytes > plan_row.storage_limit_bytes;
  email_exceeded := plan_row.email_limit_monthly IS NOT NULL
    AND usage_row.emails_sent > plan_row.email_limit_monthly;
  api_exceeded := plan_row.api_limit_monthly IS NOT NULL
    AND usage_row.api_requests > plan_row.api_limit_monthly;

  IF storage_exceeded AND email_exceeded THEN
    alert_label := 'Exceeded storage and email';
  ELSIF email_exceeded THEN
    alert_label := 'Exceeded email';
  ELSIF storage_exceeded THEN
    alert_label := 'Exceeded storage';
  ELSIF api_exceeded THEN
    alert_label := 'Exceeded API';
  END IF;

  RETURN jsonb_build_object(
    'tenantId', tenant_row.id,
    'slug', tenant_row.slug,
    'name', tenant_row.name,
    'planName', tenant_row.plan_name,
    'periodStart', usage_row.period_start,
    'storageBytes', usage_row.storage_bytes,
    'storageLimitBytes', plan_row.storage_limit_bytes,
    'emailsSent', usage_row.emails_sent,
    'emailLimit', plan_row.email_limit_monthly,
    'apiRequests', usage_row.api_requests,
    'apiLimit', plan_row.api_limit_monthly,
    'storageMeasuredAt', usage_row.storage_measured_at,
    'alert', alert_label
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.ensure_tenant_usage_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  PERFORM platform.ensure_tenant_usage_row(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_usage_after_insert ON platform.tenants;
CREATE TRIGGER tenants_usage_after_insert
AFTER INSERT ON platform.tenants
FOR EACH ROW
EXECUTE FUNCTION platform.ensure_tenant_usage_after_insert();

INSERT INTO platform.tenant_usage (tenant_id, period_start)
SELECT tenants.id, platform.current_usage_period_start()
FROM platform.tenants
ON CONFLICT (tenant_id, period_start) DO NOTHING;

CREATE OR REPLACE FUNCTION public.platform_list_tenant_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN coalesce(
    (
      SELECT jsonb_agg(platform.tenant_usage_payload(tenants.id) ORDER BY tenants.created_at DESC)
      FROM platform.tenants AS tenants
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_tenant_usage(tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  RETURN platform.tenant_usage_payload(tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_record_tenant_api_request(tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  period date := platform.current_usage_period_start();
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = tenant_id) THEN
    RETURN;
  END IF;

  INSERT INTO platform.tenant_usage (tenant_id, period_start, api_requests)
  VALUES (tenant_id, period, 1)
  ON CONFLICT (tenant_id, period_start) DO UPDATE
  SET api_requests = platform.tenant_usage.api_requests + 1,
      updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_record_tenant_email(tenant_id uuid, email_count integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  plan_row platform.plans%ROWTYPE;
  usage_row platform.tenant_usage%ROWTYPE;
  period date := platform.current_usage_period_start();
BEGIN
  IF tenant_id IS NULL OR email_count IS NULL OR email_count < 1 THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO tenant_row FROM platform.tenants WHERE id = tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO plan_row FROM platform.plans WHERE name = tenant_row.plan_name;
  usage_row := platform.ensure_tenant_usage_row(tenant_row.id);

  IF plan_row.email_limit_monthly IS NOT NULL
     AND usage_row.emails_sent + email_count > plan_row.email_limit_monthly THEN
    RAISE EXCEPTION 'usage_limit' USING ERRCODE = 'P0001';
  END IF;

  UPDATE platform.tenant_usage
  SET emails_sent = emails_sent + email_count,
      updated_at = now()
  WHERE platform.tenant_usage.tenant_id = tenant_row.id
    AND platform.tenant_usage.period_start = period;

  RETURN platform.tenant_usage_payload(tenant_row.id);
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_tenant_usage() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_tenant_usage(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_tenant_email(uuid, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_usage FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_usage() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_tenant_usage(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_email(uuid, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_usage FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_usage() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_tenant_usage(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_email(uuid, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_usage() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_tenant_usage(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_tenant_api_request(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_tenant_email(uuid, integer) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
