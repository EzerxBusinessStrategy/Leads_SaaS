-- 072 | app.sales_outreach, app.sales_outreach_settings
-- Owner: sales documents. Saved sales outreach (product introduction) emails and one settings row per tenant.
-- Purpose: app.sales_outreach stores each outreach with a per-tenant sequential number (OUT-000001), an
--   optional lead link, recipient, message, signature, commercial block (heading, price label/suffix, currency,
--   amount), included items, internal notes and a snapshot of the attached document links. app.sales_outreach_settings
--   stores the company letterhead (header/footer image as a bounded data URL), default commercial block and the
--   attachment library. Money is numeric(14,2). The platform does not send email: "Email draft opened" means the
--   user opened the draft in their own mail app, and "Sent" is a manual mark.
-- Source: packages/database/migrations/0035_tenant_sales_outreach.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Row-level security: enabled and forced on both tables; policies sales_outreach_tenant_isolation and
--   sales_outreach_settings_tenant_isolation on app.current_tenant_id(). Access is only through service-role
--   public.tenant_outreach* RPCs (REVOKE from PUBLIC/anon/authenticated).
-- Immutability: trigger app.guard_sales_outreach() blocks deletes, identity changes (tenant, number, created_at,
--   owner) and any change to a Sent record; status only moves Draft -> Email draft opened -> Sent.
-- Links: (tenant_id, lead_id) -> app.leads. New outreach must name a lead (migration 0044, not applied).
--   Historical outreach without a lead stay readable.
-- Deployment: 0035 applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22. 0044 is written
--   and not applied.

CREATE TABLE app.sales_outreach (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  outreach_number bigint NOT NULL,                 -- per tenant, assigned under pg_advisory_xact_lock
  outreach_code text GENERATED ALWAYS AS ('OUT-' || lpad(outreach_number::text, 6, '0')) STORED,
  lead_id uuid,                                    -- FK (tenant_id, lead_id) -> app.leads; required for new rows after 0044
  outreach_date date NOT NULL,
  subject text NOT NULL DEFAULT '',
  salutation text NOT NULL DEFAULT 'Dear',
  recipient_name text NOT NULL,                    -- 1..160 characters
  organization text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  mobile text NOT NULL DEFAULT '',
  contact_person text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',                -- max 5000
  signature text NOT NULL DEFAULT '',              -- max 1000
  section_heading text NOT NULL DEFAULT '',
  price_label text NOT NULL DEFAULT '',
  price_suffix text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'INR',            -- ^[A-Z]{3}$
  amount numeric(14, 2),                           -- optional, 0 <= amount < 1e12
  includes_heading text NOT NULL DEFAULT '',
  includes_items text NOT NULL DEFAULT '',         -- max 2000
  internal_notes text NOT NULL DEFAULT '',         -- max 2000, never part of the email
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,    -- array of {id,label,description,url}, max 20, 64 KB
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Email draft opened', 'Sent')),
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, outreach_number),
  UNIQUE (tenant_id, id)
);
-- Indexes: (tenant_id, created_at DESC); partial (tenant_id, lead_id); trigram on outreach_code and recipient_name.

CREATE TABLE app.sales_outreach_settings (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  header_image text NOT NULL DEFAULT '',           -- '' or data:image/(png|jpeg|webp);base64,..., max 300000 characters
  footer_image text NOT NULL DEFAULT '',           -- same rule as header_image
  defaults jsonb NOT NULL DEFAULT '{}'::jsonb,     -- object, max 16 KB
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,    -- attachment library, array max 50, 64 KB
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RPCs (service_role only): tenant_outreach_create, tenant_outreach_update, tenant_outreach_query,
--   tenant_outreach_set_status, tenant_outreach_settings_get, tenant_outreach_settings_save.