-- 065 | app.leads
-- Owner: CRM. Tenant-owned sales leads shown in the tenant Leads module and dashboard.
-- Purpose: One row per lead with per-tenant numbering (LD-000001), owner, stage, exact-decimal value,
--   optional follow-up, journey archive and soft-delete markers.
-- Source: packages/database/migrations/0030_tenant_leads_payments.sql
--   lead_direction added by packages/database/migrations/0043_lead_direction.sql (not applied).
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced; policy leads_tenant_isolation on app.current_tenant_id().
--   Access is only through service-role public.tenant_lead* and public.tenant_dashboard_summary RPCs.
-- Deployment: 0030 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21. 0043 is written
--   and not applied.

CREATE TABLE app.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  lead_number bigint NOT NULL,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT '',
  request_for text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  country_iso text NOT NULL DEFAULT 'IN',
  origin text NOT NULL DEFAULT 'Manual entry',
  lead_direction text NOT NULL DEFAULT 'Inbound',
  whatsapp_status text NOT NULL DEFAULT 'Not sent',
  status text NOT NULL DEFAULT 'Pending',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  follow_up_action text,
  follow_up_date date,
  journey_archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, lead_number),
  UNIQUE (tenant_id, id)
  -- Length, country, amount, follow-up pair, and identity CHECK constraints: see migration 0030.
  -- lead_direction CHECK Inbound|Outbound: see migration 0043.
);
