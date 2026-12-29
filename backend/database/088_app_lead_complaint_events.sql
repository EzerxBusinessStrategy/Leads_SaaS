-- 088 | app.lead_complaint_events
-- Owner: CRM / tenant support. Timeline for a lead complaint.
-- Purpose: Public events (submit, company reply, lead reply, status) and internal notes.
-- Source: packages/database/migrations/0052_tenant_lead_complaints.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy lead_complaint_events_tenant_isolation on
--   app.current_tenant_id(). Tenant-aware FK to app.lead_complaints.
-- Deployment: 0052 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.lead_complaint_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  complaint_id uuid NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL,
  visibility text NOT NULL DEFAULT 'public',
  occurred_at timestamptz NOT NULL DEFAULT now()
  -- Length, visibility, and tenant-aware complaint FK: see migration 0052.
);
