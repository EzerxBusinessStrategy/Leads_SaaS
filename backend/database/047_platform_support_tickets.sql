-- 047 | platform.support_tickets
-- Owner: platform operations. Super Admin support queue and company Support History.
-- Purpose: store one company's support tickets with operator codes, status, and assignment.
-- Source: packages/database/migrations/0008_platform_tenant_support_audit.sql
-- and packages/database/migrations/0022_platform_support_tickets.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. The API reads and writes
-- through service-role functions after platform-admin authentication.
-- Deployment: 0008 and 0022 are applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE TABLE platform.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  ticket_code text NOT NULL,
  subject text NOT NULL,
  description text NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  requester_name text NOT NULL,
  requester_email text NOT NULL,
  assignee text NOT NULL DEFAULT 'Unassigned',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
