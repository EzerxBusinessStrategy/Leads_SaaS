-- 087 | app.lead_complaints
-- Owner: CRM / tenant support. Complaints a lead raises to the tenant company.
-- Purpose: Per-tenant numbered complaints (CMP-000001) with a required lead ID, complainant
--   identity, category, status, assignee and resolution note. Separate from platform.support_tickets.
-- Source: packages/database/migrations/0052_tenant_lead_complaints.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy lead_complaints_tenant_isolation on
--   app.current_tenant_id(). Access is only through service-role public.public_complaint* and
--   public.tenant_complaint* RPCs.
-- Deployment: 0052 applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE app.lead_complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  complaint_number bigint NOT NULL,
  complaint_code text GENERATED ALWAYS AS ('CMP-' || lpad(complaint_number::text, 6, '0')) STORED,
  lead_id uuid NOT NULL,
  complainant_name text NOT NULL,
  complainant_email text NOT NULL,
  complainant_phone text NOT NULL DEFAULT '',
  subject text NOT NULL,
  description text NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  status text NOT NULL DEFAULT 'open',
  assignee_name text NOT NULL DEFAULT 'Unassigned',
  resolution_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  UNIQUE (tenant_id, complaint_number),
  UNIQUE (tenant_id, id)
  -- Length, category, status, and tenant-aware lead FK: see migration 0052.
);
