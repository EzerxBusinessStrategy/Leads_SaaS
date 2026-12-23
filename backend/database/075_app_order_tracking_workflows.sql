-- 075 | app.order_tracking_workflows
-- Owner: operations. The order tracking workflow configured by each company (one row per tenant).
-- Purpose: stores the stage list (id, name, sequence, defaultExpectedHours, enabled, required) that new orders copy
--   when they are created, the template it started from and a version. Until an administrator saves a workflow
--   the API returns a six-stage default (version 1) without a row; the first save stores version 2 and the version
--   only advances when the stages or template really change. Existing orders keep the stages they were created with.
-- Source: packages/database/migrations/0040_tenant_order_tracking.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy order_tracking_workflows_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_order_tracking_workflow_get / _workflow_save RPCs.
-- Validation: app.valid_order_workflow(stages) - 1..20 stages, unique ids and names, at least one enabled required
--   stage, expected hours null or in (0, 8760].
-- Deployment: migration 0040 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 (verified: table, forced RLS, service-role-only grants, ledger entry); the table holds no rows.

CREATE TABLE app.order_tracking_workflows (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  template text NOT NULL DEFAULT 'general-business',   -- general-business, medical-devices, manufacturing,
                                                       --   wholesale-distribution, professional-services, software-it,
                                                       --   retail-ecommerce, custom
  version integer NOT NULL DEFAULT 2 CHECK (version >= 1),
  stages jsonb NOT NULL,                               -- CHECK app.valid_order_workflow(stages)
  updated_by text NOT NULL DEFAULT '',                 -- max 254
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);