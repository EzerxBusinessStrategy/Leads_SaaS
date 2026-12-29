-- 093 | platform.tenant_api_request_logs
-- Owner: tenant administration. Company administrator API request history.
-- Purpose: Stores signed-in tenant API method, path, status, duration, actor, and time.
-- Source: packages/database/migrations/0054_tenant_api_request_logs.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced. No browser policies. Rows are written and listed
-- through service-role functions after tenant session checks. Tokens, bodies, query strings,
-- and financial payloads are not stored. Retention keeps 14 days and at most 4000 rows per tenant.
-- Deployment: 0054 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE platform.tenant_api_request_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  method text NOT NULL,
  path text NOT NULL,
  status_code integer NOT NULL,
  duration_ms integer NOT NULL
);
