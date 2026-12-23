-- Restore the usage enqueue RPC argument name expected by the worker and health probe.
-- Also qualify tenant_id parameters that collide with table columns after 0016/0017.
-- Rollback: keep the qualified bodies; do not restore the ambiguous 0016/0017 functions.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

DROP FUNCTION IF EXISTS public.platform_enqueue_usage_collect(text);

CREATE FUNCTION public.platform_enqueue_usage_collect(slot text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  job_id uuid;
BEGIN
  IF slot IS NULL
     OR slot !~ '^\d{4}-\d{2}-\d{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00\+05:30$'
     OR ((substr(slot, 12, 2)::integer * 60) + substr(slot, 15, 2)::integer) % 45 <> 0 THEN
    RAISE EXCEPTION 'invalid_slot' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.usage_jobs (name, slot, status, payload)
  VALUES (
    'platform.usage.collect',
    platform_enqueue_usage_collect.slot,
    'queued',
    jsonb_build_object(
      'name', 'platform.usage.collect',
      'slot', platform_enqueue_usage_collect.slot,
      'period', left(platform_enqueue_usage_collect.slot, 7)
    )
  )
  ON CONFLICT (slot) DO NOTHING
  RETURNING id INTO job_id;

  IF job_id IS NULL THEN
    SELECT jobs.id INTO job_id
    FROM platform.usage_jobs AS jobs
    WHERE jobs.slot = platform_enqueue_usage_collect.slot;
  END IF;

  RETURN job_id;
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
  IF platform_list_tenant_usage_events.tenant_id IS NULL THEN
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
      WHERE events.tenant_id = platform_list_tenant_usage_events.tenant_id
        AND events.period_start = platform.current_usage_period_start()
    ),
    '[]'::jsonb
  );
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
  IF platform_record_tenant_api_request.tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM platform.tenants WHERE id = platform_record_tenant_api_request.tenant_id
  ) THEN
    RETURN;
  END IF;

  INSERT INTO platform.tenant_usage (tenant_id, period_start, api_requests)
  VALUES (platform_record_tenant_api_request.tenant_id, period, 1)
  ON CONFLICT (tenant_id, period_start) DO UPDATE
  SET api_requests = platform.tenant_usage.api_requests + 1,
      updated_at = now();

  PERFORM platform.record_tenant_usage_event(
    platform_record_tenant_api_request.tenant_id,
    'api',
    'Authenticated workspace request',
    1
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_tenant_usage_events(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_usage_events(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_usage_events(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_api_request(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_enqueue_usage_collect(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_usage_events(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_tenant_api_request(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
