-- 049 | platform.provisioning_jobs
-- Owner: platform operations. Super Admin tracks company onboarding setup jobs.
-- Purpose: Real registration, administrator, password-change, and workspace activation jobs
-- for each company created from Super Admin. Operator-facing Job IDs use JOB-000001 codes from
-- platform.provisioning_job_code_seq while the UUID primary key stays internal.
-- Source: packages/database/migrations/0010_platform_tenant_provisioning.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads through
-- service-role functions after platform-admin authentication.
-- Deployment: 0010 is written and not yet applied to Supabase project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.provisioning_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code text NOT NULL,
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
  CONSTRAINT provisioning_jobs_job_code_unique UNIQUE (job_code),
  CONSTRAINT provisioning_jobs_job_code_check CHECK (job_code ~ '^JOB-[0-9]{6,}$'),
  CONSTRAINT provisioning_jobs_tenant_type_unique UNIQUE (tenant_id, job_type)
);
