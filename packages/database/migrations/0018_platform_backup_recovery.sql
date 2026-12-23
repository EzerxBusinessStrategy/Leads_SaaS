-- Platform backup jobs, retention policy, and scheduled logical snapshots.
-- These tables store Super Admin recovery evidence. They do not copy tenant business records.
-- Production restore writes are not enabled by this migration.
-- Rollback: drop the backup functions, then platform.backup_jobs and platform.backup_policy.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE SEQUENCE IF NOT EXISTS platform.backup_job_code_seq;

CREATE TABLE IF NOT EXISTS platform.backup_policy (
  id smallint PRIMARY KEY DEFAULT 1,
  schedule text NOT NULL DEFAULT 'Daily 02:00 IST',
  retention_days integer NOT NULL DEFAULT 30,
  rpo_hours integer NOT NULL DEFAULT 24,
  rto_hours integer NOT NULL DEFAULT 4,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT backup_policy_singleton CHECK (id = 1),
  CONSTRAINT backup_policy_schedule_check CHECK (
    schedule IN ('Daily 02:00 IST', 'Daily 14:00 IST', 'Weekly Sunday 02:00 IST')
  ),
  CONSTRAINT backup_policy_retention_check CHECK (retention_days BETWEEN 7 AND 365),
  CONSTRAINT backup_policy_rpo_check CHECK (rpo_hours BETWEEN 1 AND 168),
  CONSTRAINT backup_policy_rto_check CHECK (rto_hours BETWEEN 1 AND 72)
);

INSERT INTO platform.backup_policy (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform.backup_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code text NOT NULL,
  kind text NOT NULL,
  backup_name text NOT NULL,
  scope text NOT NULL,
  status text NOT NULL,
  severity text NOT NULL,
  retention_days integer NOT NULL,
  recovery text NOT NULL,
  checksum text,
  size_bytes bigint NOT NULL DEFAULT 0,
  source text NOT NULL,
  issue text NOT NULL DEFAULT 'None',
  actor text NOT NULL DEFAULT 'Super Admin',
  scheduled_slot text,
  artifact jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CONSTRAINT backup_jobs_code_unique UNIQUE (job_code),
  CONSTRAINT backup_jobs_slot_unique UNIQUE (scheduled_slot),
  CONSTRAINT backup_jobs_kind_check CHECK (kind IN ('backup', 'restore_drill', 'restore_request', 'verification')),
  CONSTRAINT backup_jobs_status_check CHECK (
    status IN ('Succeeded', 'Failed', 'Running', 'Verified', 'Mismatch', 'Blocked')
  ),
  CONSTRAINT backup_jobs_severity_check CHECK (severity IN ('healthy', 'warning', 'severe')),
  CONSTRAINT backup_jobs_retention_check CHECK (retention_days BETWEEN 7 AND 365),
  CONSTRAINT backup_jobs_size_check CHECK (size_bytes >= 0)
);

CREATE INDEX IF NOT EXISTS backup_jobs_created_at_idx
  ON platform.backup_jobs (created_at DESC);

ALTER TABLE platform.backup_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.backup_policy FORCE ROW LEVEL SECURITY;
ALTER TABLE platform.backup_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.backup_jobs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.backup_policy FROM PUBLIC;
REVOKE ALL ON platform.backup_jobs FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.next_backup_job_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  next_value bigint;
BEGIN
  next_value := nextval('platform.backup_job_code_seq');
  RETURN 'BKP-' || lpad(next_value::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_backup_policy()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'schedule', schedule,
    'retentionDays', retention_days,
    'rpoHours', rpo_hours,
    'rtoHours', rto_hours,
    'updatedAt', updated_at
  )
  FROM platform.backup_policy
  WHERE id = 1;
$$;

CREATE OR REPLACE FUNCTION public.platform_save_backup_policy(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  next_schedule text;
  next_retention integer;
  next_rpo integer;
  next_rto integer;
BEGIN
  next_schedule := coalesce(payload ->> 'schedule', 'Daily 02:00 IST');
  next_retention := coalesce((payload ->> 'retentionDays')::integer, 30);
  next_rpo := coalesce((payload ->> 'rpoHours')::integer, 24);
  next_rto := coalesce((payload ->> 'rtoHours')::integer, 4);

  IF next_schedule NOT IN ('Daily 02:00 IST', 'Daily 14:00 IST', 'Weekly Sunday 02:00 IST') THEN
    RAISE EXCEPTION 'invalid_schedule' USING ERRCODE = '22023';
  END IF;
  IF next_retention < 7 OR next_retention > 365 THEN
    RAISE EXCEPTION 'invalid_retention' USING ERRCODE = '22023';
  END IF;
  IF next_rpo < 1 OR next_rpo > 168 OR next_rto < 1 OR next_rto > 72 THEN
    RAISE EXCEPTION 'invalid_recovery_objective' USING ERRCODE = '22023';
  END IF;

  UPDATE platform.backup_policy
  SET schedule = next_schedule,
      retention_days = next_retention,
      rpo_hours = next_rpo,
      rto_hours = next_rto,
      updated_at = now()
  WHERE id = 1;

  RETURN public.platform_get_backup_policy();
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_backup_jobs()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(item ORDER BY created_at DESC), '[]'::jsonb)
  FROM (
    SELECT created_at, jsonb_build_object(
      'id', job_code,
      'kind', kind,
      'backup', backup_name,
      'scope', scope,
      'status', status,
      'severity', severity,
      'retentionDays', retention_days,
      'recovery', recovery,
      'checksum', coalesce(checksum, ''),
      'sizeBytes', size_bytes,
      'source', source,
      'issue', issue,
      'actor', actor,
      'scheduledSlot', coalesce(scheduled_slot, ''),
      'createdAt', created_at,
      'finishedAt', finished_at,
      'hasArtifact', artifact IS NOT NULL
    ) AS item
    FROM platform.backup_jobs
  ) listed;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_backup_job(job_code text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', job.job_code,
    'kind', job.kind,
    'backup', job.backup_name,
    'scope', job.scope,
    'status', job.status,
    'severity', job.severity,
    'retentionDays', job.retention_days,
    'recovery', job.recovery,
    'checksum', coalesce(job.checksum, ''),
    'sizeBytes', job.size_bytes,
    'source', job.source,
    'issue', job.issue,
    'actor', job.actor,
    'scheduledSlot', coalesce(job.scheduled_slot, ''),
    'createdAt', job.created_at,
    'finishedAt', job.finished_at,
    'hasArtifact', job.artifact IS NOT NULL,
    'artifact', job.artifact
  )
  FROM platform.backup_jobs AS job
  WHERE job.job_code = platform_get_backup_job.job_code;
$$;

CREATE OR REPLACE FUNCTION public.platform_upsert_backup_job(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  next_code text;
  next_kind text;
  next_name text;
  next_scope text;
  next_status text;
  next_severity text;
  next_retention integer;
  next_recovery text;
  next_checksum text;
  next_size bigint;
  next_source text;
  next_issue text;
  next_actor text;
  next_slot text;
  next_artifact jsonb;
BEGIN
  next_code := nullif(payload ->> 'id', '');
  IF next_code IS NULL THEN
    next_code := platform.next_backup_job_code();
  END IF;
  next_kind := coalesce(payload ->> 'kind', 'backup');
  next_name := coalesce(nullif(payload ->> 'backup', ''), 'Platform catalog backup');
  next_scope := coalesce(nullif(payload ->> 'scope', ''), 'Platform catalog');
  next_status := coalesce(payload ->> 'status', 'Succeeded');
  next_severity := coalesce(payload ->> 'severity', 'healthy');
  next_retention := coalesce((payload ->> 'retentionDays')::integer, 30);
  next_recovery := coalesce(nullif(payload ->> 'recovery', ''), 'Not verified');
  next_checksum := nullif(payload ->> 'checksum', '');
  next_size := coalesce((payload ->> 'sizeBytes')::bigint, 0);
  next_source := coalesce(nullif(payload ->> 'source', ''), 'Live platform snapshot');
  next_issue := coalesce(nullif(payload ->> 'issue', ''), 'None');
  next_actor := coalesce(nullif(payload ->> 'actor', ''), 'Super Admin');
  next_slot := nullif(payload ->> 'scheduledSlot', '');
  next_artifact := payload -> 'artifact';

  IF next_kind NOT IN ('backup', 'restore_drill', 'restore_request', 'verification') THEN
    RAISE EXCEPTION 'invalid_kind' USING ERRCODE = '22023';
  END IF;
  IF next_status NOT IN ('Succeeded', 'Failed', 'Running', 'Verified', 'Mismatch', 'Blocked') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;
  IF next_severity NOT IN ('healthy', 'warning', 'severe') THEN
    RAISE EXCEPTION 'invalid_severity' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.backup_jobs (
    job_code, kind, backup_name, scope, status, severity, retention_days, recovery,
    checksum, size_bytes, source, issue, actor, scheduled_slot, artifact, finished_at
  ) VALUES (
    next_code, next_kind, next_name, next_scope, next_status, next_severity, next_retention,
    next_recovery, next_checksum, next_size, next_source, next_issue, next_actor, next_slot,
    CASE WHEN next_artifact = 'null'::jsonb THEN NULL ELSE next_artifact END,
    CASE WHEN next_status = 'Running' THEN NULL ELSE now() END
  )
  ON CONFLICT (job_code) DO UPDATE SET
    kind = EXCLUDED.kind,
    backup_name = EXCLUDED.backup_name,
    scope = EXCLUDED.scope,
    status = EXCLUDED.status,
    severity = EXCLUDED.severity,
    retention_days = EXCLUDED.retention_days,
    recovery = EXCLUDED.recovery,
    checksum = EXCLUDED.checksum,
    size_bytes = EXCLUDED.size_bytes,
    source = EXCLUDED.source,
    issue = EXCLUDED.issue,
    actor = EXCLUDED.actor,
    artifact = coalesce(EXCLUDED.artifact, platform.backup_jobs.artifact),
    finished_at = CASE WHEN EXCLUDED.status = 'Running' THEN NULL ELSE now() END;

  RETURN public.platform_get_backup_job(next_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_enqueue_backup_job(slot text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  policy_row platform.backup_policy%ROWTYPE;
  existing platform.backup_jobs%ROWTYPE;
BEGIN
  IF slot IS NULL OR slot !~ '^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:00\+05:30$' THEN
    RAISE EXCEPTION 'invalid_slot' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO policy_row FROM platform.backup_policy WHERE id = 1;
  SELECT * INTO existing FROM platform.backup_jobs WHERE scheduled_slot = slot;
  IF FOUND THEN
    RETURN public.platform_get_backup_job(existing.job_code);
  END IF;

  INSERT INTO platform.backup_jobs (
    job_code, kind, backup_name, scope, status, severity, retention_days, recovery,
    source, issue, actor, scheduled_slot
  ) VALUES (
    platform.next_backup_job_code(),
    'backup',
    'Scheduled platform backup',
    'Platform catalog',
    'Running',
    'warning',
    coalesce(policy_row.retention_days, 30),
    'Not verified',
    'Scheduled worker snapshot',
    'The scheduled backup is running.',
    'Usage worker',
    slot
  );

  SELECT * INTO existing FROM platform.backup_jobs WHERE scheduled_slot = slot;
  RETURN public.platform_get_backup_job(existing.job_code);
END;
$$;

REVOKE ALL ON FUNCTION platform.next_backup_job_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_backup_policy() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_save_backup_policy(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_backup_jobs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_backup_job(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_upsert_backup_job(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_enqueue_backup_job(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.backup_policy FROM anon';
    EXECUTE 'REVOKE ALL ON platform.backup_jobs FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_backup_policy() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_save_backup_policy(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_backup_jobs() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_backup_job(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_upsert_backup_job(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_backup_job(text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.backup_policy FROM authenticated';
    EXECUTE 'REVOKE ALL ON platform.backup_jobs FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_backup_policy() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_save_backup_policy(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_backup_jobs() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_backup_job(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_upsert_backup_job(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_backup_job(text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_backup_policy() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_save_backup_policy(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_backup_jobs() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_backup_job(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_upsert_backup_job(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_enqueue_backup_job(text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
