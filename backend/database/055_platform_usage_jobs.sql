-- 055 | platform.usage_jobs
-- Owner: platform operations. One IST-slot collection job for all tenant storage meters.
-- Purpose: the worker claims a due job and remasures every company without Redis or BullMQ.
-- Source: packages/database/migrations/0017_platform_usage_collection.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The worker uses service-role
-- functions after process start. Super Admin usage reads stay on stored tenant_usage rows.
-- Deployment: 0017 is applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.usage_jobs (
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
  created_at timestamptz NOT NULL DEFAULT now()
);
