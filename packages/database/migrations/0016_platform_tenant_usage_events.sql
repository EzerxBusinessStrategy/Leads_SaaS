-- Per-tenant usage event ledger for the current IST month.
-- Super Admin Usage & Limits can show measured storage, recorded emails, and API requests
-- with occurrence time. This is not tenant customer billing.
-- Rollback: drop the event functions, restore the 0007 usage payload, then drop
-- platform.tenant_usage_events.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE IF NOT EXISTS platform.tenant_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  period_start date NOT NULL,
  meter text NOT NULL,
  source text NOT NULL,
  quantity bigint NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_usage_events_meter_check CHECK (meter IN ('storage', 'email', 'api')),
  CONSTRAINT tenant_usage_events_quantity_check CHECK (quantity >= 0)
);

CREATE INDEX IF NOT EXISTS tenant_usage_events_tenant_time_idx
  ON platform.tenant_usage_events (tenant_id, occurred_at DESC);

ALTER TABLE platform.tenant_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_usage_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.tenant_usage_events FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.record_tenant_usage_event(
  target_tenant uuid,
  meter_name text,
  event_source text,
  event_quantity bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  period date := platform.current_usage_period_start();
BEGIN
  IF target_tenant IS NULL OR meter_name IS NULL OR event_source IS NULL OR event_quantity IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF meter_name NOT IN ('storage', 'email', 'api') OR event_quantity < 0 THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  INSERT INTO platform.tenant_usage_events (tenant_id, period_start, meter, source, quantity)
  VALUES (target_tenant, period, meter_name, event_source, event_quantity);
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

  PERFORM platform.record_tenant_usage_event(tenant_id, 'api', 'Authenticated workspace request', 1);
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

  PERFORM platform.record_tenant_usage_event(tenant_row.id, 'email', 'Recorded email send', email_count);
  RETURN platform.tenant_usage_payload(tenant_row.id);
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
  previous bigint;
BEGIN
  INSERT INTO platform.tenant_usage (tenant_id, period_start)
  VALUES (target_tenant, period)
  ON CONFLICT (tenant_id, period_start) DO NOTHING;

  SELECT storage_bytes INTO previous
  FROM platform.tenant_usage
  WHERE tenant_id = target_tenant AND period_start = period;

  measured := platform.measure_tenant_storage_bytes(target_tenant);

  UPDATE platform.tenant_usage
  SET storage_bytes = measured,
      storage_measured_at = now(),
      updated_at = now()
  WHERE tenant_id = target_tenant AND period_start = period
  RETURNING * INTO usage_row;

  IF previous IS DISTINCT FROM measured THEN
    PERFORM platform.record_tenant_usage_event(target_tenant, 'storage', 'Storage measured', measured);
  END IF;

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
    'tenantCode', coalesce(tenant_row.tenant_code, tenant_row.id::text),
    'subscriptionCode', coalesce(tenant_row.subscription_code, tenant_row.id::text),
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
    'updatedAt', usage_row.updated_at,
    'alert', alert_label
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_tenant_usage_events(tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  RETURN coalesce(
    (
      SELECT jsonb_agg(jsonb_build_object(
        'id', events.id,
        'meter', events.meter,
        'source', events.source,
        'quantity', events.quantity,
        'occurredAt', events.occurred_at
      ) ORDER BY events.occurred_at DESC)
      FROM platform.tenant_usage_events AS events
      WHERE events.tenant_id = tenant_id
        AND events.period_start = platform.current_usage_period_start()
    ),
    '[]'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_tenant_email(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_tenant_usage_events(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.record_tenant_usage_event(uuid, text, text, bigint) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_usage_events FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_usage_events(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_email(uuid, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_usage_events FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_usage_events(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_email(uuid, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_usage_events(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_tenant_api_request(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_tenant_email(uuid, integer) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
