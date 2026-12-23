-- Finish the usage enqueue RPC after 0020.
-- Restoring the parameter name `slot` made ON CONFLICT (slot) ambiguous again.
-- Keep `slot` for PostgREST callers and conflict on the unique constraint name.
-- Rollback: keep this body; do not restore the ambiguous 0020 function.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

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
    platform_enqueue_usage_collect.slot,
    'queued',
    jsonb_build_object(
      'name', 'platform.usage.collect',
      'slot', platform_enqueue_usage_collect.slot,
      'period', left(platform_enqueue_usage_collect.slot, 7)
    )
  )
  ON CONFLICT ON CONSTRAINT usage_jobs_slot_unique DO NOTHING
  RETURNING id INTO job_id;

  IF job_id IS NULL THEN
    SELECT jobs.id INTO job_id
    FROM platform.usage_jobs AS jobs
    WHERE jobs.slot = platform_enqueue_usage_collect.slot;
  END IF;

  RETURN job_id;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_enqueue_usage_collect(text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
