-- Store real onboarding and provisioning jobs for each company.
-- Rollback: drop the functions and triggers, then platform.provisioning_jobs.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Independent of 0005 through 0009. Uses platform.tenants and platform.tenant_admins only.

CREATE SEQUENCE IF NOT EXISTS platform.provisioning_job_code_seq;

CREATE TABLE IF NOT EXISTS platform.provisioning_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code text,
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  job_type text NOT NULL,
  status text NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  max_attempts integer NOT NULL DEFAULT 3,
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provisioning_jobs_type_check CHECK (
    job_type IN (
      'register_company',
      'create_administrator',
      'first_password_change',
      'activate_workspace'
    )
  ),
  CONSTRAINT provisioning_jobs_status_check CHECK (
    status IN ('queued', 'running', 'waiting', 'completed', 'failed')
  ),
  CONSTRAINT provisioning_jobs_attempts_check CHECK (
    attempts >= 1 AND max_attempts >= 1 AND attempts <= max_attempts
  ),
  CONSTRAINT provisioning_jobs_error_check CHECK (
    error IS NULL
    OR (
      error = btrim(error)
      AND char_length(error) BETWEEN 1 AND 240
    )
  ),
  CONSTRAINT provisioning_jobs_tenant_type_unique UNIQUE (tenant_id, job_type)
);

CREATE OR REPLACE FUNCTION platform.format_provisioning_job_code(sequence_number bigint)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'JOB-' || lpad(sequence_number::text, 6, '0');
$$;

CREATE OR REPLACE FUNCTION platform.assign_provisioning_job_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  next_number bigint;
BEGIN
  IF NEW.job_code IS NOT NULL AND btrim(NEW.job_code) <> '' THEN
    RETURN NEW;
  END IF;
  next_number := nextval('platform.provisioning_job_code_seq');
  NEW.job_code := platform.format_provisioning_job_code(next_number);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS provisioning_jobs_assign_job_code ON platform.provisioning_jobs;
CREATE TRIGGER provisioning_jobs_assign_job_code
BEFORE INSERT ON platform.provisioning_jobs
FOR EACH ROW
EXECUTE FUNCTION platform.assign_provisioning_job_code();

CREATE INDEX IF NOT EXISTS provisioning_jobs_status_queued_idx
  ON platform.provisioning_jobs (status, queued_at DESC);

CREATE INDEX IF NOT EXISTS provisioning_jobs_tenant_queued_idx
  ON platform.provisioning_jobs (tenant_id, queued_at DESC);

ALTER TABLE platform.provisioning_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.provisioning_jobs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.provisioning_jobs FROM PUBLIC;
REVOKE ALL ON SEQUENCE platform.provisioning_job_code_seq FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.format_provisioning_job_code(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.assign_provisioning_job_code() FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.seed_tenant_provisioning(target_tenant uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  admin_row platform.tenant_admins%ROWTYPE;
  has_admin boolean := false;
  password_done boolean := false;
BEGIN
  IF target_tenant IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO tenant_row FROM platform.tenants WHERE id = target_tenant;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT * INTO admin_row
  FROM platform.tenant_admins
  WHERE tenant_id = target_tenant
  LIMIT 1;
  has_admin := FOUND;
  password_done := has_admin AND admin_row.must_change_password = false;

  INSERT INTO platform.provisioning_jobs (
    tenant_id, job_type, status, attempts, queued_at, started_at, finished_at, error, updated_at
  )
  VALUES (
    target_tenant,
    'register_company',
    'completed',
    1,
    tenant_row.created_at,
    tenant_row.created_at,
    tenant_row.created_at,
    NULL,
    now()
  )
  ON CONFLICT (tenant_id, job_type) DO NOTHING;

  IF NOT has_admin THEN
    RETURN;
  END IF;

  INSERT INTO platform.provisioning_jobs (
    tenant_id, job_type, status, attempts, queued_at, started_at, finished_at, error, updated_at
  )
  VALUES (
    target_tenant,
    'create_administrator',
    'completed',
    1,
    admin_row.created_at,
    admin_row.created_at,
    admin_row.created_at,
    NULL,
    now()
  )
  ON CONFLICT (tenant_id, job_type) DO NOTHING;

  INSERT INTO platform.provisioning_jobs (
    tenant_id, job_type, status, attempts, queued_at, started_at, finished_at, error, updated_at
  )
  VALUES (
    target_tenant,
    'first_password_change',
    CASE WHEN password_done THEN 'completed' ELSE 'waiting' END,
    1,
    admin_row.created_at,
    admin_row.created_at,
    CASE WHEN password_done THEN now() ELSE NULL END,
    CASE
      WHEN password_done THEN NULL
      ELSE 'Waiting for the tenant administrator to change the temporary password.'
    END,
    now()
  )
  ON CONFLICT (tenant_id, job_type) DO NOTHING;

  INSERT INTO platform.provisioning_jobs (
    tenant_id, job_type, status, attempts, queued_at, started_at, finished_at, error, updated_at
  )
  VALUES (
    target_tenant,
    'activate_workspace',
    CASE WHEN password_done THEN 'completed' ELSE 'waiting' END,
    1,
    admin_row.created_at,
    admin_row.created_at,
    CASE WHEN password_done THEN now() ELSE NULL END,
    CASE
      WHEN password_done THEN NULL
      ELSE 'Workspace activation waits until the first password change is complete.'
    END,
    now()
  )
  ON CONFLICT (tenant_id, job_type) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION platform.complete_password_provisioning(target_tenant uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF target_tenant IS NULL THEN
    RETURN;
  END IF;

  UPDATE platform.provisioning_jobs
  SET
    status = 'completed',
    finished_at = coalesce(finished_at, now()),
    error = NULL,
    updated_at = now()
  WHERE tenant_id = target_tenant
    AND job_type IN ('first_password_change', 'activate_workspace')
    AND status <> 'completed';
END;
$$;

CREATE OR REPLACE FUNCTION platform.provision_tenant_registered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  PERFORM platform.seed_tenant_provisioning(NEW.id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION platform.provision_tenant_admin_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  PERFORM platform.seed_tenant_provisioning(NEW.tenant_id);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION platform.provision_tenant_admin_password_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF NEW.must_change_password = false AND (OLD.must_change_password IS DISTINCT FROM false) THEN
    PERFORM platform.complete_password_provisioning(NEW.tenant_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_seed_provisioning ON platform.tenants;
CREATE TRIGGER tenants_seed_provisioning
AFTER INSERT ON platform.tenants
FOR EACH ROW
EXECUTE FUNCTION platform.provision_tenant_registered();

DROP TRIGGER IF EXISTS tenant_admins_seed_provisioning ON platform.tenant_admins;
CREATE TRIGGER tenant_admins_seed_provisioning
AFTER INSERT ON platform.tenant_admins
FOR EACH ROW
EXECUTE FUNCTION platform.provision_tenant_admin_created();

DROP TRIGGER IF EXISTS tenant_admins_password_provisioning ON platform.tenant_admins;
CREATE TRIGGER tenant_admins_password_provisioning
AFTER UPDATE OF must_change_password ON platform.tenant_admins
FOR EACH ROW
EXECUTE FUNCTION platform.provision_tenant_admin_password_changed();

DO $$
DECLARE
  tenant_id uuid;
BEGIN
  FOR tenant_id IN SELECT id FROM platform.tenants ORDER BY created_at ASC, id ASC
  LOOP
    PERFORM platform.seed_tenant_provisioning(tenant_id);
  END LOOP;
END $$;

SELECT setval(
  'platform.provisioning_job_code_seq',
  greatest(
    (SELECT count(*) FROM platform.provisioning_jobs WHERE job_code ~ '^JOB-[0-9]{6,}$'),
    coalesce(
      (
        SELECT max(substring(job_code from 5)::bigint)
        FROM platform.provisioning_jobs
        WHERE job_code ~ '^JOB-[0-9]{6,}$'
      ),
      0
    )
  ),
  true
);

ALTER TABLE platform.provisioning_jobs
  ALTER COLUMN job_code SET NOT NULL;

ALTER TABLE platform.provisioning_jobs
  DROP CONSTRAINT IF EXISTS provisioning_jobs_job_code_unique;

ALTER TABLE platform.provisioning_jobs
  ADD CONSTRAINT provisioning_jobs_job_code_unique UNIQUE (job_code);

ALTER TABLE platform.provisioning_jobs
  DROP CONSTRAINT IF EXISTS provisioning_jobs_job_code_check;

ALTER TABLE platform.provisioning_jobs
  ADD CONSTRAINT provisioning_jobs_job_code_check
  CHECK (job_code ~ '^JOB-[0-9]{6,}$');

CREATE OR REPLACE FUNCTION public.platform_list_provisioning_jobs()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', jobs.id,
        'jobCode', jobs.job_code,
        'tenantId', tenants.id,
        'company', tenants.name,
        'slug', tenants.slug,
        'jobType', jobs.job_type,
        'status', jobs.status,
        'attempts', jobs.attempts,
        'maxAttempts', jobs.max_attempts,
        'queuedAt', jobs.queued_at,
        'startedAt', jobs.started_at,
        'finishedAt', jobs.finished_at,
        'error', jobs.error,
        'updatedAt', jobs.updated_at
      )
      ORDER BY jobs.queued_at DESC, jobs.job_code ASC, jobs.id DESC
    ),
    '[]'::jsonb
  )
  FROM platform.provisioning_jobs AS jobs
  JOIN platform.tenants AS tenants ON tenants.id = jobs.tenant_id;
$$;

CREATE OR REPLACE FUNCTION public.platform_retry_provisioning_job(job_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  job_row platform.provisioning_jobs%ROWTYPE;
  admin_row platform.tenant_admins%ROWTYPE;
  password_done boolean := false;
BEGIN
  IF job_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO job_row FROM platform.provisioning_jobs WHERE id = job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF job_row.status = 'completed' THEN
    RETURN jsonb_build_object(
      'id', job_row.id,
      'status', job_row.status,
      'attempts', job_row.attempts,
      'error', job_row.error,
      'finishedAt', job_row.finished_at,
      'updatedAt', job_row.updated_at
    );
  END IF;

  IF job_row.attempts >= job_row.max_attempts THEN
    UPDATE platform.provisioning_jobs
    SET
      status = 'failed',
      error = 'Retry limit reached for this provisioning job.',
      updated_at = now()
    WHERE id = job_row.id
    RETURNING * INTO job_row;
  ELSE
    SELECT * INTO admin_row
    FROM platform.tenant_admins
    WHERE tenant_id = job_row.tenant_id
    LIMIT 1;
    password_done := FOUND AND admin_row.must_change_password = false;

    IF job_row.job_type IN ('first_password_change', 'activate_workspace') AND password_done THEN
      PERFORM platform.complete_password_provisioning(job_row.tenant_id);
      SELECT * INTO job_row FROM platform.provisioning_jobs WHERE id = job_id;
    ELSIF job_row.job_type IN ('first_password_change', 'activate_workspace') THEN
      UPDATE platform.provisioning_jobs
      SET
        attempts = least(attempts + 1, max_attempts),
        status = 'waiting',
        error = CASE
          WHEN job_row.job_type = 'first_password_change'
            THEN 'Waiting for the tenant administrator to change the temporary password.'
          ELSE 'Workspace activation waits until the first password change is complete.'
        END,
        updated_at = now()
      WHERE id = job_row.id
      RETURNING * INTO job_row;
    ELSIF job_row.job_type IN ('register_company', 'create_administrator') THEN
      PERFORM platform.seed_tenant_provisioning(job_row.tenant_id);
      UPDATE platform.provisioning_jobs
      SET
        attempts = least(attempts + 1, max_attempts),
        status = 'completed',
        finished_at = coalesce(finished_at, now()),
        error = NULL,
        updated_at = now()
      WHERE id = job_row.id
      RETURNING * INTO job_row;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'id', job_row.id,
    'status', job_row.status,
    'attempts', job_row.attempts,
    'error', job_row.error,
    'finishedAt', job_row.finished_at,
    'updatedAt', job_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_complete_tenant_password_provisioning(tenant_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  PERFORM platform.complete_password_provisioning(tenant_id);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION platform.seed_tenant_provisioning(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.complete_password_provisioning(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.provision_tenant_registered() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.provision_tenant_admin_created() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.provision_tenant_admin_password_changed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_provisioning_jobs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_retry_provisioning_job(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_complete_tenant_password_provisioning(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.provisioning_jobs FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_provisioning_jobs() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_retry_provisioning_job(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_complete_tenant_password_provisioning(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.provisioning_jobs FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_provisioning_jobs() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_retry_provisioning_job(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_complete_tenant_password_provisioning(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_provisioning_jobs() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_retry_provisioning_job(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_complete_tenant_password_provisioning(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
