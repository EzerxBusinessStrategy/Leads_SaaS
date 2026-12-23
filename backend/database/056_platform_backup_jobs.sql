-- 056 | platform.backup_jobs
-- Owner: platform operations. Logical backup, verification, and restore-drill records.
-- Purpose: Super Admin Backup & Recovery history and downloadable platform snapshots.
-- Source: packages/database/migrations/0018_platform_backup_recovery.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. Super Admin APIs use
-- service-role functions. Artifacts store platform catalog metadata only, not tenant
-- business records or Auth secrets.
-- Deployment: 0018 is applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.backup_jobs (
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
  finished_at timestamptz
);
