-- 061 | platform.audit_events
-- Owner: platform operations. Super Admin reads immutable platform and company audit history.
-- Purpose: Audit Logs lists recorded events with operator codes such as EVT-000001.
-- Source: packages/database/migrations/0025_platform_audit_directory.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. Events are append-only through
-- service-role functions after platform-operator authentication. Tenant ID may be null for
-- platform-scoped events. Details must not store passwords, tokens, or tenant business records.
-- Deployment: 0025 is applied on hosted project dsrkpowffwtmfcwelkwa.
-- Tenant administrator logs read this table through tenant_activity_list. Migration 0051 adds
-- search, actor, module, action, date, and page filters; 0051 applied 2026-12-29.

CREATE TABLE platform.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES platform.tenants (id),
  event_code text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  detail text NOT NULL
);
