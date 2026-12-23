-- 048 | platform.audit_events
-- Owner: platform operations. Super Admin reads immutable, paginated audit logs for one company.
-- Purpose: Company Audit History shows that tenant's recorded platform events, newest first.
-- Source: packages/database/migrations/0008_platform_tenant_support_audit.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. Events are append-only through
-- service-role functions after platform-admin or tenant-admin authentication.
-- Deployment: 0008 is applied on hosted project dsrkpowffwtmfcwelkwa. 0025 extends this table
-- with event codes and platform-scoped rows; see backend/database/061_platform_audit_events.sql.

CREATE TABLE platform.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  detail text NOT NULL
);
