-- 078 | app.order_tracking_activities
-- Owner: operations. Append-only history of what changed on an order.
-- Purpose: one row per recorded change (order created, stage started / completed / skipped / reopened, assignee,
--   delivery provider, tracking reference or remarks changed) with the previous and new values and the name of the
--   administrator who made it. Rows are never updated or deleted.
-- Source: packages/database/migrations/0040_tenant_order_tracking.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy order_tracking_activities_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_order_tracking* RPCs.
-- Immutability: trigger app.guard_order_tracking_activities() blocks every update and delete.
-- Links: (tenant_id, order_id) -> app.order_trackings.
-- Deployment: migration 0040 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 (verified: table, forced RLS, service-role-only grants, ledger entry); the table holds no rows.

CREATE TABLE app.order_tracking_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,         -- stable display order
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  order_id uuid NOT NULL,                          -- FK (tenant_id, order_id) -> app.order_trackings
  stage_key text,                                  -- null for order-level changes
  action text NOT NULL,                            -- 1..160
  previous_value text NOT NULL DEFAULT '',         -- max 2000
  new_value text NOT NULL DEFAULT '',              -- max 2000
  actor_name text NOT NULL,                        -- 1..100
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Indexes: (tenant_id, order_id, seq DESC).