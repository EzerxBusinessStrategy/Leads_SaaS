-- Draft quotations can be edited or deleted. Sent quotations stay immutable except for status.
-- Scope: app.guard_quotations, tenant_quotation_update, tenant_quotation_delete, and
-- tenant_quotations_query bucket filters for Drafts versus issued quotations.
-- Design notes:
--   * Save still creates a Draft with a QT- number. Draft content may change. Delete is allowed
--     only while the quotation is a Draft and is not linked to a proforma invoice or order.
--   * After Send, content is immutable. Status still moves Draft -> Sent -> Accepted or Rejected.
--   * bucket=drafts returns Draft rows, including expired drafts. bucket=issued returns every
--     non-draft quotation.
-- Rollback: restore the 0033 guard and query function, then drop the update and delete RPCs.
--   Rolling back after drafts were edited keeps the latest saved content.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE OR REPLACE FUNCTION app.guard_quotations()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'Draft' THEN
      RAISE EXCEPTION 'quotations cannot be deleted' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'Draft' AND NEW.status = 'Draft' THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'status' - 'updated_at' - 'quotation_code')
     IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at' - 'quotation_code') THEN
    RAISE EXCEPTION 'saved quotations are immutable except for their status' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_quotation_update(
  p_tenant_id uuid,
  p_code text,
  p_quotation jsonb,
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
  lead_code_text text := nullif(p_quotation ->> 'leadCode', '');
  customer text;
  tz text := 'UTC';
  sub numeric := nullif(p_quotation ->> 'subtotal', '')::numeric;
  tax numeric := nullif(p_quotation ->> 'taxAmount', '')::numeric;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_quotation IS NULL OR jsonb_typeof(p_quotation) <> 'object' THEN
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

  SELECT * INTO quote
  FROM app.quotations AS q
  WHERE q.tenant_id = p_tenant_id AND q.quotation_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF quote.status <> 'Draft' THEN
    RAISE EXCEPTION 'quotation_not_draft' USING ERRCODE = '23514';
  END IF;

  IF lead_code_text IS NOT NULL THEN
    SELECT * INTO lead_row
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
    END IF;
  ELSE
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
  END IF;

  customer := nullif(btrim(coalesce(p_quotation ->> 'customerName', '')), '');
  IF customer IS NULL THEN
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

  UPDATE app.quotations
  SET
    lead_id = lead_row.id,
    customer_name = customer,
    customer_email = coalesce(p_quotation ->> 'customerEmail', ''),
    subject = coalesce(p_quotation ->> 'subject', ''),
    document_type = coalesce(nullif(p_quotation ->> 'documentType', ''), 'Domestic'),
    quotation_date = (p_quotation ->> 'quotationDate')::date,
    expiry_date = (p_quotation ->> 'expiryDate')::date,
    currency = coalesce(nullif(p_quotation ->> 'currency', ''), 'INR'),
    subtotal = sub,
    tax_amount = CASE WHEN sub IS NULL THEN NULL ELSE coalesce(tax, 0) END,
    total = CASE WHEN sub IS NULL THEN NULL ELSE sub + coalesce(tax, 0) END,
    details = coalesce(p_quotation -> 'details', '[]'::jsonb),
    updated_at = now()
  WHERE id = quote.id
  RETURNING * INTO quote;

  RETURN app.quotation_json(
    to_jsonb(quote) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    ),
    (now() AT TIME ZONE tz)::date,
    true
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_quotation_delete(
  p_tenant_id uuid,
  p_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  quote app.quotations%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL THEN
    RAISE EXCEPTION 'invalid_quotation' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO quote
  FROM app.quotations AS q
  WHERE q.tenant_id = p_tenant_id AND q.quotation_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF quote.status <> 'Draft' THEN
    RAISE EXCEPTION 'quotation_not_draft' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM app.proforma_invoices AS p
    WHERE p.tenant_id = p_tenant_id AND p.quotation_id = quote.id
  ) OR EXISTS (
    SELECT 1 FROM app.order_trackings AS o
    WHERE o.tenant_id = p_tenant_id AND o.quotation_id = quote.id
  ) THEN
    RAISE EXCEPTION 'quotation_in_use' USING ERRCODE = '23514';
  END IF;

  DELETE FROM app.quotations WHERE id = quote.id;
  RETURN jsonb_build_object('code', quote.quotation_code, 'deleted', true);
END;
$$;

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
  f_bucket text := nullif(filters ->> 'bucket', '');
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
        f_bucket IS NULL
        OR (f_bucket = 'drafts' AND b.status = 'Draft')
        OR (f_bucket = 'issued' AND b.status <> 'Draft')
      )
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

REVOKE ALL ON FUNCTION public.tenant_quotation_update(uuid, text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_quotation_delete(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_update(uuid, text, jsonb, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_delete(uuid, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_update(uuid, text, jsonb, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_delete(uuid, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_update(uuid, text, jsonb, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_delete(uuid, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotations_query(uuid, jsonb, integer, integer, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
