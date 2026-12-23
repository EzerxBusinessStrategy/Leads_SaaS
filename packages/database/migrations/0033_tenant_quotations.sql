-- Tenant quotations.
-- Scope: app.quotations, the app.quotation_json helper, an immutability guard, and service-role-only
-- public.tenant_quotation* RPCs used by the NestJS API after it resolves the tenant from a verified
-- administrator session.
-- Design notes:
--   * Every quotation receives a per-tenant unique number (QT-000001) under an advisory lock. Clients
--     cannot supply the number, the tenant, or the total.
--   * A quotation may be linked to one lead (tenant-aware foreign key) or stand alone.
--   * Amounts are optional. When present they are stored exactly: total = subtotal + tax_amount.
--     Tax is entered, not calculated.
--   * Content is immutable once saved; only the status can move: Draft -> Sent -> Accepted or
--     Rejected. "Expired" is derived at read time (Draft or Sent past the expiry date) and is never
--     stored. Expired quotations cannot be sent or accepted. Corrections are new quotations.
--   * Items, terms, company, bank and signatory details are kept in the details jsonb snapshot in the
--     section/label shape the workspace form uses.
-- Rollback: drop the public.tenant_quotation* functions, app.quotation_json and
-- app.guard_quotations, then drop app.quotations. Rolling back deletes quotation rows.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 with explicit approval, after a
-- rolled-back dry run.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS app.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  quotation_number bigint NOT NULL,
  quotation_code text GENERATED ALWAYS AS ('QT-' || lpad(quotation_number::text, 6, '0')) STORED,
  lead_id uuid,
  customer_name text NOT NULL,
  customer_email text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  document_type text NOT NULL DEFAULT 'Domestic',
  quotation_date date NOT NULL,
  expiry_date date NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  subtotal numeric(14, 2),
  tax_amount numeric(14, 2),
  total numeric(14, 2),
  status text NOT NULL DEFAULT 'Draft',
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT quotations_tenant_number_unique UNIQUE (tenant_id, quotation_number),
  CONSTRAINT quotations_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT quotations_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT quotations_number_check CHECK (quotation_number > 0),
  CONSTRAINT quotations_customer_check CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 160),
  CONSTRAINT quotations_email_check CHECK (char_length(customer_email) <= 254),
  CONSTRAINT quotations_subject_check CHECK (char_length(subject) <= 200),
  CONSTRAINT quotations_document_type_check CHECK (document_type IN ('Domestic', 'Export')),
  CONSTRAINT quotations_dates_check CHECK (expiry_date >= quotation_date),
  CONSTRAINT quotations_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT quotations_amounts_check CHECK (
    (subtotal IS NULL AND tax_amount IS NULL AND total IS NULL)
    OR (
      subtotal IS NOT NULL AND tax_amount IS NOT NULL AND total IS NOT NULL
      AND subtotal >= 0 AND subtotal < 1000000000000
      AND tax_amount >= 0 AND tax_amount < 1000000000000
      AND total > 0 AND total = subtotal + tax_amount
    )
  ),
  CONSTRAINT quotations_status_check CHECK (status IN ('Draft', 'Sent', 'Accepted', 'Rejected')),
  CONSTRAINT quotations_details_check CHECK (
    jsonb_typeof(details) = 'array' AND pg_column_size(details) <= 65536
  ),
  CONSTRAINT quotations_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT quotations_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS quotations_tenant_created_idx
  ON app.quotations (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS quotations_tenant_lead_idx
  ON app.quotations (tenant_id, lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS quotations_code_trgm_idx
  ON app.quotations USING gin (quotation_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS quotations_customer_trgm_idx
  ON app.quotations USING gin (customer_name extensions.gin_trgm_ops);

ALTER TABLE app.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.quotations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS quotations_tenant_isolation ON app.quotations;
CREATE POLICY quotations_tenant_isolation ON app.quotations
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.quotations FROM PUBLIC;

-- Saved quotation content never changes and rows are never deleted. Only the status (and its
-- timestamp) may move. Generated columns are not yet computed in a BEFORE trigger, so they are excluded.
CREATE OR REPLACE FUNCTION app.guard_quotations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'quotations cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - 'status' - 'updated_at' - 'quotation_code')
     IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at' - 'quotation_code') THEN
    RAISE EXCEPTION 'saved quotations are immutable except for their status' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS quotations_guard ON app.quotations;
CREATE TRIGGER quotations_guard
  BEFORE UPDATE OR DELETE ON app.quotations
  FOR EACH ROW EXECUTE FUNCTION app.guard_quotations();

REVOKE ALL ON FUNCTION app.guard_quotations() FROM PUBLIC;

-- row_json keys: every app.quotations column, plus lead_code, lead_first, lead_last.
CREATE OR REPLACE FUNCTION app.quotation_json(row_json jsonb, p_today date, include_details boolean)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'quotation_code',
    'leadCode', row_json ->> 'lead_code',
    'leadName', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
    'customerName', row_json ->> 'customer_name',
    'customerEmail', row_json ->> 'customer_email',
    'subject', row_json ->> 'subject',
    'documentType', row_json ->> 'document_type',
    'quotationDate', row_json ->> 'quotation_date',
    'expiryDate', row_json ->> 'expiry_date',
    'currency', row_json ->> 'currency',
    'subtotal', row_json ->> 'subtotal',
    'taxAmount', row_json ->> 'tax_amount',
    'total', row_json ->> 'total',
    'status', row_json ->> 'status',
    'expired', (
      (row_json ->> 'status') IN ('Draft', 'Sent')
      AND (row_json ->> 'expiry_date')::date < p_today
    ),
    'details', CASE WHEN include_details THEN row_json -> 'details' ELSE '[]'::jsonb END,
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

REVOKE ALL ON FUNCTION app.quotation_json(jsonb, date, boolean) FROM PUBLIC;

-- Quotation creation. The number is issued here, never accepted from the client.
CREATE OR REPLACE FUNCTION public.tenant_quotation_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_quotation jsonb,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  lead_row app.leads%ROWTYPE;
  next_number bigint;
  created app.quotations%ROWTYPE;
  lead_code_text text := nullif(p_quotation ->> 'leadCode', '');
  customer text;
  tz text := 'UTC';
  sub numeric := nullif(p_quotation ->> 'subtotal', '')::numeric;
  tax numeric := nullif(p_quotation ->> 'taxAmount', '')::numeric;
BEGIN
  IF p_tenant_id IS NULL OR p_quotation IS NULL OR jsonb_typeof(p_quotation) <> 'object' THEN
    RAISE EXCEPTION 'invalid_quotation' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN
    tz := p_timezone;
  END IF;

  IF lead_code_text IS NOT NULL THEN
    SELECT * INTO lead_row
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
    END IF;
  END IF;

  customer := nullif(btrim(coalesce(p_quotation ->> 'customerName', '')), '');
  IF customer IS NULL AND lead_code_text IS NOT NULL THEN
    customer := coalesce(
      nullif(btrim(lead_row.organization), ''),
      nullif(btrim(lead_row.first_name || ' ' || lead_row.last_name), '')
    );
  END IF;
  IF customer IS NULL THEN
    RAISE EXCEPTION 'invalid_customer' USING ERRCODE = '22023';
  END IF;
  IF sub IS NULL AND tax IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_amounts' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.quotations:' || p_tenant_id::text, 0));
  SELECT coalesce(max(quotation_number), 0) + 1 INTO next_number
  FROM app.quotations WHERE tenant_id = p_tenant_id;

  INSERT INTO app.quotations (
    tenant_id, quotation_number, lead_id, customer_name, customer_email, subject, document_type,
    quotation_date, expiry_date, currency, subtotal, tax_amount, total, details, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    CASE WHEN lead_code_text IS NULL THEN NULL ELSE lead_row.id END,
    customer,
    coalesce(p_quotation ->> 'customerEmail', ''),
    coalesce(p_quotation ->> 'subject', ''),
    coalesce(nullif(p_quotation ->> 'documentType', ''), 'Domestic'),
    (p_quotation ->> 'quotationDate')::date,
    (p_quotation ->> 'expiryDate')::date,
    coalesce(nullif(p_quotation ->> 'currency', ''), 'INR'),
    sub,
    CASE WHEN sub IS NULL THEN NULL ELSE coalesce(tax, 0) END,
    CASE WHEN sub IS NULL THEN NULL ELSE sub + coalesce(tax, 0) END,
    coalesce(p_quotation -> 'details', '[]'::jsonb),
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.quotation_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_code_text,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    ),
    (now() AT TIME ZONE tz)::date,
    true
  );
END;
$$;

-- Server-side search and filters.
-- Filters: search (code, customer, email, subject, owner, lead code), leadCode, status
-- (Draft | Sent | Accepted | Rejected | Expired), currency, from, to (quotation date), includeDetails.
-- p_timezone decides what "today" means for the derived Expired status.
CREATE OR REPLACE FUNCTION public.tenant_quotations_query(
  p_tenant_id uuid,
  p_filters jsonb,
  p_limit integer,
  p_offset integer,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  filters jsonb := coalesce(p_filters, '{}'::jsonb);
  tz text := 'UTC';
  today date;
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  f_lead text := nullif(filters ->> 'leadCode', '');
  f_status text := nullif(filters ->> 'status', '');
  f_currency text := nullif(filters ->> 'currency', '');
  f_from date := nullif(filters ->> 'from', '')::date;
  f_to date := nullif(filters ->> 'to', '')::date;
  f_details boolean := coalesce((filters ->> 'includeDetails')::boolean, false);
  row_limit integer := least(greatest(coalesce(p_limit, 25), 1), 500);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN
    tz := p_timezone;
  END IF;
  today := (now() AT TIME ZONE tz)::date;
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT
      q.*,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      (q.status IN ('Draft', 'Sent') AND q.expiry_date < today) AS is_expired
    FROM app.quotations AS q
    LEFT JOIN app.leads AS l ON l.tenant_id = q.tenant_id AND l.id = q.lead_id
    WHERE q.tenant_id = p_tenant_id
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_lead IS NULL OR b.lead_code = f_lead)
      AND (
        f_status IS NULL
        OR (f_status = 'Expired' AND b.is_expired)
        OR (f_status <> 'Expired' AND b.status = f_status AND NOT b.is_expired)
      )
      AND (f_currency IS NULL OR b.currency = f_currency)
      AND (f_from IS NULL OR b.quotation_date >= f_from)
      AND (f_to IS NULL OR b.quotation_date <= f_to)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.quotation_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_email ILIKE '%' || app.escape_like(t.term) || '%'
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
        jsonb_agg(app.quotation_json(to_jsonb(pg), today, f_details) ORDER BY pg.created_at DESC, pg.quotation_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, quotation_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Moves a quotation along Draft -> Sent -> Accepted or Rejected. Returns NULL when the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_quotation_set_status(
  p_tenant_id uuid,
  p_code text,
  p_status text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  quote app.quotations%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  tz text := 'UTC';
  today date;
  allowed boolean;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL THEN
    RAISE EXCEPTION 'invalid_quotation' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN
    tz := p_timezone;
  END IF;
  today := (now() AT TIME ZONE tz)::date;

  IF p_status IS NULL OR p_status NOT IN ('Sent', 'Accepted', 'Rejected') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO quote
  FROM app.quotations AS q
  WHERE q.tenant_id = p_tenant_id AND q.quotation_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  allowed := (quote.status = 'Draft' AND p_status = 'Sent')
    OR (quote.status = 'Sent' AND p_status IN ('Accepted', 'Rejected'));
  IF NOT allowed THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;
  IF p_status IN ('Sent', 'Accepted') AND quote.expiry_date < today THEN
    RAISE EXCEPTION 'quotation_expired' USING ERRCODE = '23514';
  END IF;

  UPDATE app.quotations SET status = p_status, updated_at = now()
  WHERE id = quote.id
  RETURNING * INTO quote;

  IF quote.lead_id IS NOT NULL THEN
    SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = quote.lead_id;
  END IF;

  RETURN app.quotation_json(
    to_jsonb(quote) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    ),
    today,
    true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.quotations FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.quotations FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
