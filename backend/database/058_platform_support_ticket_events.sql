-- 058 | platform.support_ticket_events
-- Owner: platform operations. Append-only Super Admin ticket history.
-- Purpose: record ticket open, assignment, status, priority, and note events for one company.
-- Source: packages/database/migrations/0022_platform_support_tickets.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads events through
-- service-role functions after platform-admin authentication. Events do not store tenant
-- business records, passwords, or tokens.
-- Deployment: 0022 is applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.support_ticket_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  ticket_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL
);
