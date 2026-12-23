-- 077 | app.order_tracking_stages
-- Owner: operations. The stages of one order, copied from the workflow when the order is created.
-- Purpose: records each stage's name, sequence, whether it is required, expected hours, status (Pending / In Progress
--   / Completed / Skipped), the start and completion times a person recorded, due time, assignee, notes and
--   flat string details (for example delivery provider and tracking reference). Only optional stages can be Skipped.
--   A stage can start or complete only after every earlier stage is Completed or Skipped; times cannot be in the
--   future and completion cannot precede the start.
-- Source: packages/database/migrations/0040_tenant_order_tracking.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy order_tracking_stages_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_order_tracking* RPCs.
-- Immutability: trigger app.guard_order_tracking_stages() blocks deletes and any change to the stage's identity
--   (order, key, name, sequence, required); only status, times, expected hours, assignee, notes and details change.
-- Uniqueness: (tenant_id, order_id, stage_key); (tenant_id, order_id, sequence).
-- Links: (tenant_id, order_id) -> app.order_trackings.
-- Deployment: migration 0040 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 (verified: table, forced RLS, service-role-only grants, ledger entry); the table holds no rows.

CREATE TABLE app.order_tracking_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  order_id uuid NOT NULL,                          -- FK (tenant_id, order_id) -> app.order_trackings
  stage_key text NOT NULL,                         -- workflow stage id; ^[a-z0-9][a-z0-9-]{0,63}$
  name text NOT NULL,                              -- 1..80
  sequence integer NOT NULL CHECK (sequence BETWEEN 1 AND 20),
  required boolean NOT NULL,
  expected_hours numeric(8, 2) CHECK (expected_hours IS NULL OR (expected_hours > 0 AND expected_hours <= 8760)),
  status text NOT NULL DEFAULT 'Pending',          -- Pending, In Progress, Completed, Skipped
  started_at timestamptz,                          -- required for In Progress / Completed
  due_at timestamptz,                              -- started_at + expected hours when both are known
  completed_at timestamptz,                        -- required for Completed, >= started_at
  assigned_to text NOT NULL DEFAULT '',            -- max 120
  notes text NOT NULL DEFAULT '',                  -- max 1200
  details jsonb NOT NULL DEFAULT '{}'::jsonb,      -- flat object of short strings (app.valid_order_stage_details)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id, stage_key),
  UNIQUE (tenant_id, order_id, sequence)
);
-- Indexes: (tenant_id, order_id, sequence); (tenant_id, stage_key, status).