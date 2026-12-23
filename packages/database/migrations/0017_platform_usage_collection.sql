-- Collect tenant storage on a 45-minute IST schedule and serve stored usage snapshots.
-- Super Admin and tenant usage reads no longer remasure storage.
-- Jobs live in Supabase. BullMQ is not used because it requires Redis.
-- Rollback: restore 0007/0016 usage functions, then drop the job functions and platform.usage_jobs.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE IF NOT EXISTS platform.usage_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slot text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  payload jsonb NOT NULL,
  last_error text,
  locked_at timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT usage_jobs_slot_unique UNIQUE (slot),
  CONSTRAINT usage_jobs_name_check CHECK (name = 'platform.usage.collect'),
  CONSTRAINT usage_jobs_status_check CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
  CONSTRAINT usage_jobs_attempts_check CHECK (attempts >= 0 AND max_attempts >= 1)
);

CREATE INDEX IF NOT EXISTS usage_jobs_claim_idx
  ON platform.usage_jobs (status, available_at, created_at);

ALTER TABLE platform.usage_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.usage_jobs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.usage_jobs FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.ensure_tenant_usage_row(target_tenant uuid)
RETURNS platform.tenant_usage
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  period date := platform.current_usage_period_start();
  usage_row platform.tenant_usage%ROWTYPE;
BEGIN
  INSERT INTO platform.tenant_usage (tenant_id, period_start)
  VALUES (target_tenant, period)
  ON CONFLICT (tenant_id, period_start) DO NOTHING;

  SELECT * INTO usage_row
  FROM platform.tenant_usage
  WHERE tenant_id = target_tenant AND period_start = period;

  RETURN usage_row;
END;
$$;

CREATE OR REPLACE FUNCTION platform.collect_tenant_usage_row(target_tenant uuid)
RETURNS platform.tenant_usage
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  period date := platform.current_usage_period_start();
  usage_row platform.tenant_usage%ROWTYPE;
  previous bigint;
  measured bigint;
BEGIN
  usage_row := platform.ensure_tenant_usage_row(target_tenant);
  previous := usage_row.storage_bytes;
  measured := platform.measure_tenant_storage_bytes(target_tenant);

  UPDATE platform.tenant_usage
  SET storage_bytes = measured,
      storage_measured_at = now(),
      updated_at = now()
  WHERE tenant_id = target_tenant AND period_start = period
  RETURNING * INTO usage_row;

  IF previous IS DISTINCT FROM measured
     AND to_regprocedure('platform.record_tenant_usage_event(uuid,text,text,bigint)') IS NOT NULL THEN
    PERFORM platform.record_tenant_usage_event(target_tenant, 'storage', 'Storage measured', measured);
  END IF;

  RETURN usage_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_collect_tenant_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row record;
  collected integer := 0;
BEGIN
  FOR tenant_row IN
    SELECT tenants.id FROM platform.tenants AS tenants ORDER BY tenants.created_at
  LOOP
    PERFORM platform.collect_tenant_usage_row(tenant_row.id);
    collected := collected + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'collected', collected,
    'periodStart', platform.current_usage_period_start(),
    'measuredAt', now()
  );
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

CREATE OR REPLACE FUNCTION public.platform_enqueue_usage_collect(slot text)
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
    slot,
    'queued',
    jsonb_build_object(
      'name', 'platform.usage.collect',
      'slot', slot,
      'period', left(slot, 7)
    )
  )
  ON CONFLICT (slot) DO NOTHING
  RETURNING id INTO job_id;

  IF job_id IS NULL THEN
    SELECT jobs.id INTO job_id FROM platform.usage_jobs AS jobs WHERE jobs.slot = slot;
  END IF;

  RETURN job_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_claim_usage_job()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  job_row platform.usage_jobs%ROWTYPE;
BEGIN
  UPDATE platform.usage_jobs AS jobs
  SET status = 'running',
      attempts = jobs.attempts + 1,
      locked_at = now(),
      started_at = coalesce(jobs.started_at, now()),
      last_error = NULL
  WHERE jobs.id = (
    SELECT candidate.id
    FROM platform.usage_jobs AS candidate
    WHERE (
        candidate.status IN ('queued', 'failed')
        AND candidate.attempts < candidate.max_attempts
        AND candidate.available_at <= now()
      )
      OR (
        candidate.status = 'running'
        AND candidate.locked_at < now() - interval '10 minutes'
        AND candidate.attempts < candidate.max_attempts
      )
    ORDER BY candidate.created_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  )
  RETURNING * INTO job_row;

  IF job_row.id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', job_row.id,
    'name', job_row.name,
    'slot', job_row.slot,
    'status', job_row.status,
    'attempts', job_row.attempts,
    'payload', job_row.payload
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_complete_usage_job(job_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  UPDATE platform.usage_jobs
  SET status = 'succeeded',
      finished_at = now(),
      locked_at = NULL,
      last_error = NULL
  WHERE id = job_id AND status = 'running';
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_fail_usage_job(job_id uuid, error_text text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  job_row platform.usage_jobs%ROWTYPE;
BEGIN
  SELECT * INTO job_row FROM platform.usage_jobs WHERE id = job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE platform.usage_jobs
  SET status = 'failed',
      last_error = left(coalesce(error_text, 'usage collection failed'), 240),
      locked_at = NULL,
      finished_at = CASE WHEN job_row.attempts >= job_row.max_attempts THEN now() ELSE NULL END,
      available_at = now() + make_interval(secs => least(300, job_row.attempts * 30))
  WHERE id = job_id;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_collect_tenant_usage() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_claim_usage_job() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_complete_usage_job(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_fail_usage_job(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.collect_tenant_usage_row(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.usage_jobs FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_collect_tenant_usage() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_claim_usage_job() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_complete_usage_job(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_fail_usage_job(uuid, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.usage_jobs FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_collect_tenant_usage() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_claim_usage_job() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_complete_usage_job(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_fail_usage_job(uuid, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_collect_tenant_usage() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_enqueue_usage_collect(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_claim_usage_job() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_complete_usage_job(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_fail_usage_job(uuid, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
