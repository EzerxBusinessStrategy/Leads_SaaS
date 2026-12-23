-- 057 | platform.backup_policy
-- Owner: platform operations. One retention, schedule, RPO, and RTO policy row.
-- Purpose: Super Admin Backup & Recovery policy used by on-demand and scheduled backups.
-- Source: packages/database/migrations/0018_platform_backup_recovery.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies.
-- Deployment: 0018 is applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.backup_policy (
  id smallint PRIMARY KEY DEFAULT 1,
  schedule text NOT NULL DEFAULT 'Daily 02:00 IST',
  retention_days integer NOT NULL DEFAULT 30,
  rpo_hours integer NOT NULL DEFAULT 24,
  rto_hours integer NOT NULL DEFAULT 4,
  updated_at timestamptz NOT NULL DEFAULT now()
);
