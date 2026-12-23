-- Tenant sales outreach records and workspace outreach settings.
-- Scope: app.sales_outreach (the saved outreach emails), app.sales_outreach_settings (one row per tenant:
-- letterhead images, default commercial block, document library), the app.outreach_json helper, a guard
-- trigger, and service-role-only public.tenant_outreach* RPCs used by the NestJS API after it resolves the
-- tenant from a verified administrator session.
-- Design notes:
--   * Every outreach record receives a per-tenant unique number (OUT-000001) under an advisory lock. Clients
--     cannot supply the number, the tenant, or the owner.
--   * An outreach record may be linked to one lead (tenant-aware foreign key) or stand alone.
--   * Records are editable drafts until they are marked Sent. Status only moves forward:
--     Draft -> Email draft opened -> Sent. "Email draft opened" means the user opened the message in their own
--     mail app; the platform does not send the email, so Sent is a manual mark, not proof of delivery.
--     A Sent record is locked and records are never deleted.
--   * The attached documents are a snapshot of the library entries chosen at save time.
--   * Settings hold neutral company-wide content only. Letterhead images are bounded data URLs (png, jpeg or
--     webp) readable only through the authenticated tenant API, never through a public URL.
-- Rollback: drop the public.tenant_outreach* functions, app.outreach_json and app.guard_sales_outreach, then
-- drop app.sales_outreach and app.sales_outreach_settings. Rolling back deletes outreach rows and settings.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 with authorization.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS app.sales_outreach (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  outreach_number bigint NOT NULL,
  outreach_code text GENERATED ALWAYS AS ('OUT-' || lpad(outreach_number::text, 6, '0')) STORED,
  lead_id uuid,
  outreach_date date NOT NULL,
  subject text NOT NULL DEFAULT '',
  salutation text NOT NULL DEFAULT 'Dear',
  recipient_name text NOT NULL,
  organization text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  mobile text NOT NULL DEFAULT '',
  contact_person text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  signature text NOT NULL DEFAULT '',
  section_heading text NOT NULL DEFAULT '',
  price_label text NOT NULL DEFAULT '',
  price_suffix text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'INR',
  amount numeric(14, 2),
  includes_heading text NOT NULL DEFAULT '',
  includes_items text NOT NULL DEFAULT '',
  internal_notes text NOT NULL DEFAULT '',
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'Draft',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sales_outreach_tenant_number_unique UNIQUE (tenant_id, outreach_number),
  CONSTRAINT sales_outreach_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT sales_outreach_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT sales_outreach_number_check CHECK (outreach_number > 0),
  CONSTRAINT sales_outreach_recipient_check CHECK (char_length(btrim(recipient_name)) BETWEEN 1 AND 160),
  CONSTRAINT sales_outreach_subject_check CHECK (char_length(subject) <= 200),
  CONSTRAINT sales_outreach_salutation_check CHECK (char_length(salutation) <= 80),
  CONSTRAINT sales_outreach_organization_check CHECK (char_length(organization) <= 180),
  CONSTRAINT sales_outreach_email_check CHECK (char_length(email) <= 254),
  CONSTRAINT sales_outreach_mobile_check CHECK (char_length(mobile) <= 40),
  CONSTRAINT sales_outreach_contact_check CHECK (char_length(contact_person) <= 160),
  CONSTRAINT sales_outreach_message_check CHECK (char_length(message) <= 5000),
  CONSTRAINT sales_outreach_signature_check CHECK (char_length(signature) <= 1000),
  CONSTRAINT sales_outreach_section_heading_check CHECK (char_length(section_heading) <= 160),
  CONSTRAINT sales_outreach_price_label_check CHECK (char_length(price_label) <= 120),
  CONSTRAINT sales_outreach_price_suffix_check CHECK (char_length(price_suffix) <= 80),
  CONSTRAINT sales_outreach_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT sales_outreach_amount_check CHECK (amount IS NULL OR (amount >= 0 AND amount < 1000000000000)),
  CONSTRAINT sales_outreach_includes_heading_check CHECK (char_length(includes_heading) <= 160),
  CONSTRAINT sales_outreach_includes_items_check CHECK (char_length(includes_items) <= 2000),
  CONSTRAINT sales_outreach_notes_check CHECK (char_length(internal_notes) <= 2000),
  CONSTRAINT sales_outreach_documents_check CHECK (
    jsonb_typeof(documents) = 'array' AND jsonb_array_length(documents) <= 20
    AND pg_column_size(documents) <= 65536
  ),
  CONSTRAINT sales_outreach_status_check CHECK (status IN ('Draft', 'Email draft opened', 'Sent')),
  CONSTRAINT sales_outreach_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT sales_outreach_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS sales_outreach_tenant_created_idx
  ON app.sales_outreach (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sales_outreach_tenant_lead_idx
  ON app.sales_outreach (tenant_id, lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sales_outreach_code_trgm_idx
  ON app.sales_outreach USING gin (outreach_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS sales_outreach_recipient_trgm_idx
  ON app.sales_outreach USING gin (recipient_name extensions.gin_trgm_ops);

ALTER TABLE app.sales_outreach ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.sales_outreach FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sales_outreach_tenant_isolation ON app.sales_outreach;
CREATE POLICY sales_outreach_tenant_isolation ON app.sales_outreach
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.sales_outreach FROM PUBLIC;

-- Records are never deleted, the identity columns never change, a Sent record is locked, and the status
-- only moves forward.
CREATE OR REPLACE FUNCTION app.guard_sales_outreach()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_rank integer;
  new_rank integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'sales outreach cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF NEW.tenant_id <> OLD.tenant_id
     OR NEW.outreach_number <> OLD.outreach_number
     OR NEW.created_at <> OLD.created_at
     OR NEW.owner_ref <> OLD.owner_ref
     OR NEW.owner_name <> OLD.owner_name THEN
    RAISE EXCEPTION 'sales outreach identity cannot be changed' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'Sent' THEN
    RAISE EXCEPTION 'a sent outreach is locked' USING ERRCODE = '23514';
  END IF;
  old_rank := CASE OLD.status WHEN 'Draft' THEN 0 WHEN 'Email draft opened' THEN 1 ELSE 2 END;
  new_rank := CASE NEW.status WHEN 'Draft' THEN 0 WHEN 'Email draft opened' THEN 1 ELSE 2 END;
  IF new_rank < old_rank THEN
    RAISE EXCEPTION 'the outreach status cannot move backwards' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sales_outreach_guard ON app.sales_outreach;
CREATE TRIGGER sales_outreach_guard
  BEFORE UPDATE OR DELETE ON app.sales_outreach
  FOR EACH ROW EXECUTE FUNCTION app.guard_sales_outreach();

REVOKE ALL ON FUNCTION app.guard_sales_outreach() FROM PUBLIC;

-- row_json keys: every app.sales_outreach column, plus lead_code, lead_first, lead_last.
CREATE OR REPLACE FUNCTION app.outreach_json(row_json jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'outreach_code',
    'leadCode', row_json ->> 'lead_code',
    'leadName', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
    'date', row_json ->> 'outreach_date',
    'subject', row_json ->> 'subject',
    'salutation', row_json ->> 'salutation',
    'recipientName', row_json ->> 'recipient_name',
    'organization', row_json ->> 'organization',
    'email', row_json ->> 'email',
    'mobile', row_json ->> 'mobile',
    'contactPerson', row_json ->> 'contact_person',
    'message', row_json ->> 'message',
    'signature', row_json ->> 'signature',
    'sectionHeading', row_json ->> 'section_heading',
    'priceLabel', row_json ->> 'price_label',
    'priceSuffix', row_json ->> 'price_suffix',
    'currency', row_json ->> 'currency',
    'amount', row_json ->> 'amount',
    'includesHeading', row_json ->> 'includes_heading',
    'includesItems', row_json ->> 'includes_items',
    'internalNotes', row_json ->> 'internal_notes',
    'documents', row_json -> 'documents',
    'status', row_json ->> 'status',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

REVOKE ALL ON FUNCTION app.outreach_json(jsonb) FROM PUBLIC;

-- Creation. The number is issued here, never accepted from the client.
CREATE OR REPLACE FUNCTION public.tenant_outreach_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_outreach jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  lead_row app.leads%ROWTYPE;
  next_number bigint;
  created app.sales_outreach%ROWTYPE;
  lead_code_text text := nullif(p_outreach ->> 'leadCode', '');
  new_status text := coalesce(nullif(p_outreach ->> 'status', ''), 'Draft');
BEGIN
  IF p_tenant_id IS NULL OR p_outreach IS NULL OR jsonb_typeof(p_outreach) <> 'object' THEN
    RAISE EXCEPTION 'invalid_outreach' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF new_status NOT IN ('Draft', 'Email draft opened') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  IF lead_code_text IS NOT NULL THEN
    SELECT * INTO lead_row
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
    END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.sales_outreach:' || p_tenant_id::text, 0));
  SELECT coalesce(max(outreach_number), 0) + 1 INTO next_number
  FROM app.sales_outreach WHERE tenant_id = p_tenant_id;

  INSERT INTO app.sales_outreach (
    tenant_id, outreach_number, lead_id, outreach_date, subject, salutation, recipient_name, organization,
    email, mobile, contact_person, message, signature, section_heading, price_label, price_suffix, currency,
    amount, includes_heading, includes_items, internal_notes, documents, status, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    CASE WHEN lead_code_text IS NULL THEN NULL ELSE lead_row.id END,
    (p_outreach ->> 'date')::date,
    coalesce(p_outreach ->> 'subject', ''),
    coalesce(p_outreach ->> 'salutation', ''),
    coalesce(p_outreach ->> 'recipientName', ''),
    coalesce(p_outreach ->> 'organization', ''),
    coalesce(p_outreach ->> 'email', ''),
    coalesce(p_outreach ->> 'mobile', ''),
    coalesce(p_outreach ->> 'contactPerson', ''),
    coalesce(p_outreach ->> 'message', ''),
    coalesce(p_outreach ->> 'signature', ''),
    coalesce(p_outreach ->> 'sectionHeading', ''),
    coalesce(p_outreach ->> 'priceLabel', ''),
    coalesce(p_outreach ->> 'priceSuffix', ''),
    coalesce(nullif(p_outreach ->> 'currency', ''), 'INR'),
    nullif(p_outreach ->> 'amount', '')::numeric,
    coalesce(p_outreach ->> 'includesHeading', ''),
    coalesce(p_outreach ->> 'includesItems', ''),
    coalesce(p_outreach ->> 'internalNotes', ''),
    coalesce(p_outreach -> 'documents', '[]'::jsonb),
    new_status,
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.outreach_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_code_text,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    )
  );
END;
$$;

-- Replaces the editable content of a draft. Returns NULL when the code is unknown. A Sent record is locked,
-- and the status can only stay the same or move forward to "Email draft opened".
CREATE OR REPLACE FUNCTION public.tenant_outreach_update(
  p_tenant_id uuid,
  p_code text,
  p_outreach jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  existing app.sales_outreach%ROWTYPE;
  updated app.sales_outreach%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  lead_code_text text := nullif(p_outreach ->> 'leadCode', '');
  new_status text;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_outreach IS NULL OR jsonb_typeof(p_outreach) <> 'object' THEN
    RAISE EXCEPTION 'invalid_outreach' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO existing
  FROM app.sales_outreach AS o
  WHERE o.tenant_id = p_tenant_id AND o.outreach_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF existing.status = 'Sent' THEN
    RAISE EXCEPTION 'outreach_locked' USING ERRCODE = '23514';
  END IF;

  new_status := coalesce(nullif(p_outreach ->> 'status', ''), existing.status);
  IF new_status NOT IN ('Draft', 'Email draft opened')
     OR (existing.status = 'Email draft opened' AND new_status = 'Draft') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  IF lead_code_text IS NOT NULL THEN
    SELECT * INTO lead_row
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
    END IF;
  END IF;

  UPDATE app.sales_outreach SET
    lead_id = CASE WHEN lead_code_text IS NULL THEN NULL ELSE lead_row.id END,
    outreach_date = (p_outreach ->> 'date')::date,
    subject = coalesce(p_outreach ->> 'subject', ''),
    salutation = coalesce(p_outreach ->> 'salutation', ''),
    recipient_name = coalesce(p_outreach ->> 'recipientName', ''),
    organization = coalesce(p_outreach ->> 'organization', ''),
    email = coalesce(p_outreach ->> 'email', ''),
    mobile = coalesce(p_outreach ->> 'mobile', ''),
    contact_person = coalesce(p_outreach ->> 'contactPerson', ''),
    message = coalesce(p_outreach ->> 'message', ''),
    signature = coalesce(p_outreach ->> 'signature', ''),
    section_heading = coalesce(p_outreach ->> 'sectionHeading', ''),
    price_label = coalesce(p_outreach ->> 'priceLabel', ''),
    price_suffix = coalesce(p_outreach ->> 'priceSuffix', ''),
    currency = coalesce(nullif(p_outreach ->> 'currency', ''), 'INR'),
    amount = nullif(p_outreach ->> 'amount', '')::numeric,
    includes_heading = coalesce(p_outreach ->> 'includesHeading', ''),
    includes_items = coalesce(p_outreach ->> 'includesItems', ''),
    internal_notes = coalesce(p_outreach ->> 'internalNotes', ''),
    documents = coalesce(p_outreach -> 'documents', '[]'::jsonb),
    status = new_status,
    updated_at = now()
  WHERE id = existing.id
  RETURNING * INTO updated;

  RETURN app.outreach_json(
    to_jsonb(updated) || jsonb_build_object(
      'lead_code', CASE WHEN lead_code_text IS NULL THEN NULL ELSE lead_row.lead_code END,
      'lead_first', CASE WHEN lead_code_text IS NULL THEN NULL ELSE lead_row.first_name END,
      'lead_last', CASE WHEN lead_code_text IS NULL THEN NULL ELSE lead_row.last_name END
    )
  );
END;
$$;

-- Server-side search and filters.
-- Filters: search (code, recipient, organization, email, subject, owner, lead code), leadCode,
-- status (Draft | Email draft opened | Sent), from, to (outreach date).
CREATE OR REPLACE FUNCTION public.tenant_outreach_query(
  p_tenant_id uuid,
  p_filters jsonb,
  p_limit integer,
  p_offset integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  filters jsonb := coalesce(p_filters, '{}'::jsonb);
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  f_lead text := nullif(filters ->> 'leadCode', '');
  f_status text := nullif(filters ->> 'status', '');
  f_from date := nullif(filters ->> 'from', '')::date;
  f_to date := nullif(filters ->> 'to', '')::date;
  row_limit integer := least(greatest(coalesce(p_limit, 25), 1), 500);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT o.*, l.lead_code, l.first_name AS lead_first, l.last_name AS lead_last
    FROM app.sales_outreach AS o
    LEFT JOIN app.leads AS l ON l.tenant_id = o.tenant_id AND l.id = o.lead_id
    WHERE o.tenant_id = p_tenant_id
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_status IS NULL OR b.status = f_status)
      AND (f_from IS NULL OR b.outreach_date >= f_from)
      AND (f_to IS NULL OR b.outreach_date <= f_to)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.outreach_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.recipient_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.organization ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.email ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.subject ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.owner_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.lead_code, '') ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(
        jsonb_agg(app.outreach_json(to_jsonb(pg)) ORDER BY pg.created_at DESC, pg.outreach_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, outreach_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Marks a record as sent. Allowed from Draft or Email draft opened. Returns NULL when the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_outreach_set_status(
  p_tenant_id uuid,
  p_code text,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  existing app.sales_outreach%ROWTYPE;
  lead_row app.leads%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL THEN
    RAISE EXCEPTION 'invalid_outreach' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  IF p_status IS DISTINCT FROM 'Sent' THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO existing
  FROM app.sales_outreach AS o
  WHERE o.tenant_id = p_tenant_id AND o.outreach_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF existing.status = 'Sent' THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  UPDATE app.sales_outreach SET status = 'Sent', updated_at = now()
  WHERE id = existing.id
  RETURNING * INTO existing;

  IF existing.lead_id IS NOT NULL THEN
    SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = existing.lead_id;
  END IF;

  RETURN app.outreach_json(
    to_jsonb(existing) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    )
  );
END;
$$;

-- Workspace outreach settings: one row per tenant.
CREATE TABLE IF NOT EXISTS app.sales_outreach_settings (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  header_image text NOT NULL DEFAULT '',
  footer_image text NOT NULL DEFAULT '',
  defaults jsonb NOT NULL DEFAULT '{}'::jsonb,
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sales_outreach_settings_header_check CHECK (
    header_image = '' OR (char_length(header_image) <= 300000 AND header_image ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')
  ),
  CONSTRAINT sales_outreach_settings_footer_check CHECK (
    footer_image = '' OR (char_length(footer_image) <= 300000 AND footer_image ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$')
  ),
  CONSTRAINT sales_outreach_settings_defaults_check CHECK (
    jsonb_typeof(defaults) = 'object' AND pg_column_size(defaults) <= 16384
  ),
  CONSTRAINT sales_outreach_settings_documents_check CHECK (
    jsonb_typeof(documents) = 'array' AND jsonb_array_length(documents) <= 50
    AND pg_column_size(documents) <= 65536
  ),
  CONSTRAINT sales_outreach_settings_updated_by_check CHECK (char_length(updated_by) <= 254)
);

ALTER TABLE app.sales_outreach_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.sales_outreach_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sales_outreach_settings_tenant_isolation ON app.sales_outreach_settings;
CREATE POLICY sales_outreach_settings_tenant_isolation ON app.sales_outreach_settings
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.sales_outreach_settings FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.outreach_settings_json(row_data app.sales_outreach_settings)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'headerImage', coalesce(row_data.header_image, ''),
    'footerImage', coalesce(row_data.footer_image, ''),
    'defaults', coalesce(row_data.defaults, '{}'::jsonb),
    'documents', coalesce(row_data.documents, '[]'::jsonb),
    'updatedAt', row_data.updated_at
  );
$$;

REVOKE ALL ON FUNCTION app.outreach_settings_json(app.sales_outreach_settings) FROM PUBLIC;

-- Reads the tenant's settings; a tenant that never saved any gets empty settings (never another tenant's).
CREATE OR REPLACE FUNCTION public.tenant_outreach_settings_get(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  stored app.sales_outreach_settings%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO stored FROM app.sales_outreach_settings AS s WHERE s.tenant_id = p_tenant_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'headerImage', '', 'footerImage', '', 'defaults', '{}'::jsonb, 'documents', '[]'::jsonb, 'updatedAt', NULL
    );
  END IF;
  RETURN app.outreach_settings_json(stored);
END;
$$;

-- Saves only the keys present in p_settings (headerImage, footerImage, defaults, documents).
CREATE OR REPLACE FUNCTION public.tenant_outreach_settings_save(
  p_tenant_id uuid,
  p_actor text,
  p_settings jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  stored app.sales_outreach_settings%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'invalid_settings' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  INSERT INTO app.sales_outreach_settings AS s (
    tenant_id, header_image, footer_image, defaults, documents, updated_by, updated_at
  )
  VALUES (
    p_tenant_id,
    coalesce(p_settings ->> 'headerImage', ''),
    coalesce(p_settings ->> 'footerImage', ''),
    coalesce(p_settings -> 'defaults', '{}'::jsonb),
    coalesce(p_settings -> 'documents', '[]'::jsonb),
    left(coalesce(p_actor, ''), 254),
    now()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    header_image = CASE WHEN p_settings ? 'headerImage' THEN coalesce(p_settings ->> 'headerImage', '') ELSE s.header_image END,
    footer_image = CASE WHEN p_settings ? 'footerImage' THEN coalesce(p_settings ->> 'footerImage', '') ELSE s.footer_image END,
    defaults = CASE WHEN p_settings ? 'defaults' THEN coalesce(p_settings -> 'defaults', '{}'::jsonb) ELSE s.defaults END,
    documents = CASE WHEN p_settings ? 'documents' THEN coalesce(p_settings -> 'documents', '[]'::jsonb) ELSE s.documents END,
    updated_by = left(coalesce(p_actor, ''), 254),
    updated_at = now()
  RETURNING * INTO stored;

  RETURN app.outreach_settings_json(stored);
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_outreach_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_outreach_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_outreach_query(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_outreach_set_status(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_outreach_settings_get(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_outreach_settings_save(uuid, text, jsonb) FROM PUBLIC;

DO $$
DECLARE
  signature text;
  signatures text[] := ARRAY[
    'public.tenant_outreach_create(uuid, text, text, jsonb)',
    'public.tenant_outreach_update(uuid, text, jsonb)',
    'public.tenant_outreach_query(uuid, jsonb, integer, integer)',
    'public.tenant_outreach_set_status(uuid, text, text)',
    'public.tenant_outreach_settings_get(uuid)',
    'public.tenant_outreach_settings_save(uuid, text, jsonb)'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.sales_outreach FROM anon';
    EXECUTE 'REVOKE ALL ON app.sales_outreach_settings FROM anon';
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.sales_outreach FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.sales_outreach_settings FROM authenticated';
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM authenticated';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'GRANT EXECUTE ON FUNCTION ' || signature || ' TO service_role';
    END LOOP;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';