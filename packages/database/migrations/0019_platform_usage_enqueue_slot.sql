-- Fix usage-job enqueue after 0017.
-- The function parameter name `slot` collided with platform.usage_jobs.slot, so hosted
-- enqueue failed with an ambiguous column reference. Rename the parameter and qualify it.
-- Rollback: restore the 0017 function body only if enqueue is confirmed working.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

DROP FUNCTION IF EXISTS public.platform_enqueue_usage_collect(text);

CREATE FUNCTION public.platform_enqueue_usage_collect(collect_slot text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  job_id uuid;
BEGIN
  IF collect_slot IS NULL
     OR collect_slot !~ '^\d{4}-\d{2}-\d{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00\+05:30$'
     OR ((substr(collect_slot, 12, 2)::integer * 60) + substr(collect_slot, 15, 2)::integer) % 45 <> 0 THEN
    RAISE EXCEPTION 'invalid_slot' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.usage_jobs (name, slot, status, payload)
  VALUES (
    'platform.usage.collect',
    collect_slot,
    'queued',
    jsonb_build_object(
      'name', 'platform.usage.collect',
      'slot', collect_slot,
      'period', left(collect_slot, 7)
    )
  )
  ON CONFLICT (slot) DO NOTHING
  RETURNING id INTO job_id;

  IF job_id IS NULL THEN
    SELECT jobs.id INTO job_id
    FROM platform.usage_jobs AS jobs
    WHERE jobs.slot = collect_slot;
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
