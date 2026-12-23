-- Tenant proforma invoices.
-- Scope: app.proforma_invoices, the app.proforma_json helper, an immutability guard, and service-role-only
-- public.tenant_proforma* RPCs used by the NestJS API after it resolves the tenant from a verified
-- administrator session.
-- Design notes:
--   * Every proforma invoice receives a per-tenant unique number (PI-000001) under an advisory lock.
--     Clients cannot supply the number, the tenant, or the total.
--   * A proforma invoice may be linked to one lead and/or one quotation (tenant-aware foreign keys) or
--     stand alone. A quotation link without a lead inherits the quotation's lead; a lead that differs from
--     the quotation's lead is rejected. Rejected quotations cannot be used as a source.
--   * Amounts are optional. When present they are stored exactly: total = subtotal + tax_amount.
--     Tax is entered, not calculated.
--   * Content is immutable once saved; only the status can move: Draft -> Issued -> Cancelled, or
--     Draft -> Cancelled. Cancelled is final. Corrections are new proforma invoices.
--   * Items, terms, references, company, bank and signatory details are kept in the details jsonb snapshot
--     in the section/label shape the workspace form uses.
--   * A proforma invoice is not a tax invoice: it has no tax invoice number and does not take payments.
-- Rollback: drop the public.tenant_proforma* functions, app.proforma_json and app.guard_proforma_invoices,
-- then drop app.proforma_invoices. Rolling back deletes proforma invoice rows.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 with explicit approval, after a
-- rolled-back dry run.

CREATE TABLE IF NOT EXISTS app.proforma_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  proforma_number bigint NOT NULL,
  proforma_code text GENERATED ALWAYS AS ('PI-' || lpad(proforma_number::text, 6, '0')) STORED,
  lead_id uuid,
  quotation_id uuid,
  customer_name text NOT NULL,
  customer_email text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  document_type text NOT NULL DEFAULT 'Domestic',
  proforma_date date NOT NULL,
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
  CONSTRAINT proforma_invoices_tenant_number_unique UNIQUE (tenant_id, proforma_number),
  CONSTRAINT proforma_invoices_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT proforma_invoices_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT proforma_invoices_quotation_fk FOREIGN KEY (tenant_id, quotation_id)
    REFERENCES app.quotations (tenant_id, id),
  CONSTRAINT proforma_invoices_number_check CHECK (proforma_number > 0),
  CONSTRAINT proforma_invoices_customer_check CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 160),
  CONSTRAINT proforma_invoices_email_check CHECK (char_length(customer_email) <= 254),
  CONSTRAINT proforma_invoices_subject_check CHECK (char_length(subject) <= 200),
  CONSTRAINT proforma_invoices_document_type_check CHECK (document_type IN ('Domestic', 'Export')),
  CONSTRAINT proforma_invoices_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT proforma_invoices_amounts_check CHECK (
    (subtotal IS NULL AND tax_amount IS NULL AND total IS NULL)
    OR (
      subtotal IS NOT NULL AND tax_amount IS NOT NULL AND total IS NOT NULL
      AND subtotal >= 0 AND subtotal < 1000000000000
      AND tax_amount >= 0 AND tax_amount < 1000000000000
      AND total > 0 AND total = subtotal + tax_amount
    )
  ),
  CONSTRAINT proforma_invoices_status_check CHECK (status IN ('Draft', 'Issued', 'Cancelled')),
  CONSTRAINT proforma_invoices_details_check CHECK (
    jsonb_typeof(details) = 'array' AND pg_column_size(details) <= 65536
  ),
  CONSTRAINT proforma_invoices_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT proforma_invoices_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS proforma_invoices_tenant_created_idx
  ON app.proforma_invoices (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS proforma_invoices_tenant_lead_idx
  ON app.proforma_invoices (tenant_id, lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS proforma_invoices_tenant_quotation_idx
  ON app.proforma_invoices (tenant_id, quotation_id) WHERE quotation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS proforma_invoices_code_trgm_idx
  ON app.proforma_invoices USING gin (proforma_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS proforma_invoices_customer_trgm_idx
  ON app.proforma_invoices USING gin (customer_name extensions.gin_trgm_ops);

ALTER TABLE app.proforma_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.proforma_invoices FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS proforma_invoices_tenant_isolation ON app.proforma_invoices;
CREATE POLICY proforma_invoices_tenant_isolation ON app.proforma_invoices
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.proforma_invoices FROM PUBLIC;

-- Saved proforma content never changes and rows are never deleted. Only the status (and its
-- timestamp) may move. Generated columns are not yet computed in a BEFORE trigger, so they are excluded.
CREATE OR REPLACE FUNCTION app.guard_proforma_invoices()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'proforma invoices cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - 'status' - 'updated_at' - 'proforma_code')
     IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at' - 'proforma_code') THEN
    RAISE EXCEPTION 'saved proforma invoices are immutable except for their status' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS proforma_invoices_guard ON app.proforma_invoices;
CREATE TRIGGER proforma_invoices_guard
  BEFORE UPDATE OR DELETE ON app.proforma_invoices
  FOR EACH ROW EXECUTE FUNCTION app.guard_proforma_invoices();

REVOKE ALL ON FUNCTION app.guard_proforma_invoices() FROM PUBLIC;

-- row_json keys: every app.proforma_invoices column, plus lead_code, lead_first, lead_last and
-- linked_quotation_code.
CREATE OR REPLACE FUNCTION app.proforma_json(row_json jsonb, include_details boolean)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'proforma_code',
    'leadCode', row_json ->> 'lead_code',
    'leadName', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
    'quotationCode', row_json ->> 'linked_quotation_code',
    'customerName', row_json ->> 'customer_name',
    'customerEmail', row_json ->> 'customer_email',
    'subject', row_json ->> 'subject',
    'documentType', row_json ->> 'document_type',
    'proformaDate', row_json ->> 'proforma_date',
    'currency', row_json ->> 'currency',
    'subtotal', row_json ->> 'subtotal',
    'taxAmount', row_json ->> 'tax_amount',
    'total', row_json ->> 'total',
    'status', row_json ->> 'status',
    'details', CASE WHEN include_details THEN row_json -> 'details' ELSE '[]'::jsonb END,
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

REVOKE ALL ON FUNCTION app.proforma_json(jsonb, boolean) FROM PUBLIC;

-- Proforma creation. The number is issued here, never accepted from the client.
CREATE OR REPLACE FUNCTION public.tenant_proforma_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_proforma jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  lead_row app.leads%ROWTYPE;
  quote_row app.quotations%ROWTYPE;
  quote_lead app.leads%ROWTYPE;
  next_number bigint;
  created app.proforma_invoices%ROWTYPE;
  lead_code_text text := nullif(p_proforma ->> 'leadCode', '');
  quotation_code_text text := nullif(p_proforma ->> 'quotationCode', '');
  effective_lead_id uuid;
  customer text;
  sub numeric := nullif(p_proforma ->> 'subtotal', '')::numeric;
  tax numeric := nullif(p_proforma ->> 'taxAmount', '')::numeric;
BEGIN
  IF p_tenant_id IS NULL OR p_proforma IS NULL OR jsonb_typeof(p_proforma) <> 'object' THEN
    RAISE EXCEPTION 'invalid_proforma' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  IF lead_code_text IS NOT NULL THEN
    SELECT * INTO lead_row
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
    END IF;
    effective_lead_id := lead_row.id;
  END IF;

  IF quotation_code_text IS NOT NULL THEN
    SELECT * INTO quote_row
    FROM app.quotations AS q
    WHERE q.tenant_id = p_tenant_id AND q.quotation_code = quotation_code_text;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_quotation' USING ERRCODE = '23503';
    END IF;
    IF quote_row.status = 'Rejected' THEN
      RAISE EXCEPTION 'quotation_rejected' USING ERRCODE = '23514';
    END IF;
    IF quote_row.lead_id IS NOT NULL THEN
      IF effective_lead_id IS NULL THEN
        effective_lead_id := quote_row.lead_id;
        SELECT * INTO lead_row FROM app.leads AS l
        WHERE l.tenant_id = p_tenant_id AND l.id = quote_row.lead_id;
      ELSIF effective_lead_id <> quote_row.lead_id THEN
        RAISE EXCEPTION 'lead_mismatch' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  customer := nullif(btrim(coalesce(p_proforma ->> 'customerName', '')), '');
  IF customer IS NULL AND effective_lead_id IS NOT NULL THEN
    customer := coalesce(
      nullif(btrim(lead_row.organization), ''),
      nullif(btrim(lead_row.first_name || ' ' || lead_row.last_name), '')
    );
  END IF;
  IF customer IS NULL AND quotation_code_text IS NOT NULL THEN
    customer := nullif(btrim(quote_row.customer_name), '');
  END IF;
  IF customer IS NULL THEN
    RAISE EXCEPTION 'invalid_customer' USING ERRCODE = '22023';
  END IF;
  IF sub IS NULL AND tax IS NOT NULL THEN
    RAISE EXCEPTION 'invalid_amounts' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.proforma_invoices:' || p_tenant_id::text, 0));
  SELECT coalesce(max(proforma_number), 0) + 1 INTO next_number
  FROM app.proforma_invoices WHERE tenant_id = p_tenant_id;

  INSERT INTO app.proforma_invoices (
    tenant_id, proforma_number, lead_id, quotation_id, customer_name, customer_email, subject,
    document_type, proforma_date, currency, subtotal, tax_amount, total, details, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    effective_lead_id,
    CASE WHEN quotation_code_text IS NULL THEN NULL ELSE quote_row.id END,
    customer,
    coalesce(p_proforma ->> 'customerEmail', ''),
    coalesce(p_proforma ->> 'subject', ''),
    coalesce(nullif(p_proforma ->> 'documentType', ''), 'Domestic'),
    (p_proforma ->> 'proformaDate')::date,
    coalesce(nullif(p_proforma ->> 'currency', ''), 'INR'),
    sub,
    CASE WHEN sub IS NULL THEN NULL ELSE coalesce(tax, 0) END,
    CASE WHEN sub IS NULL THEN NULL ELSE sub + coalesce(tax, 0) END,
    coalesce(p_proforma -> 'details', '[]'::jsonb),
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.proforma_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', CASE WHEN effective_lead_id IS NULL THEN NULL ELSE lead_row.lead_code END,
      'lead_first', CASE WHEN effective_lead_id IS NULL THEN NULL ELSE lead_row.first_name END,
      'lead_last', CASE WHEN effective_lead_id IS NULL THEN NULL ELSE lead_row.last_name END,
      'linked_quotation_code', quotation_code_text
    ),
    true
  );
END;
$$;

-- Server-side search and filters.
-- Filters: search (code, customer, email, subject, owner, lead code, quotation code), leadCode,
-- quotationCode, status (Draft | Issued | Cancelled), currency, from, to (proforma date), includeDetails.
CREATE OR REPLACE FUNCTION public.tenant_proformas_query(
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
  f_quotation text := nullif(filters ->> 'quotationCode', '');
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
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT
      p.*,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      q.quotation_code AS linked_quotation_code
    FROM app.proforma_invoices AS p
    LEFT JOIN app.leads AS l ON l.tenant_id = p.tenant_id AND l.id = p.lead_id
    LEFT JOIN app.quotations AS q ON q.tenant_id = p.tenant_id AND q.id = p.quotation_id
    WHERE p.tenant_id = p_tenant_id
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_quotation IS NULL OR b.linked_quotation_code = f_quotation)
      AND (f_status IS NULL OR b.status = f_status)
      AND (f_currency IS NULL OR b.currency = f_currency)
      AND (f_from IS NULL OR b.proforma_date >= f_from)
      AND (f_to IS NULL OR b.proforma_date <= f_to)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.proforma_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_email ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.subject ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.owner_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.lead_code, '') ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.linked_quotation_code, '') ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(
        jsonb_agg(app.proforma_json(to_jsonb(pg), f_details) ORDER BY pg.created_at DESC, pg.proforma_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, proforma_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Moves a proforma invoice along Draft -> Issued -> Cancelled (or Draft -> Cancelled). Returns NULL when
-- the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_proforma_set_status(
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
  pro app.proforma_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  linked_code text;
  allowed boolean;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL THEN
    RAISE EXCEPTION 'invalid_proforma' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  IF p_status IS NULL OR p_status NOT IN ('Issued', 'Cancelled') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO pro
  FROM app.proforma_invoices AS p
  WHERE p.tenant_id = p_tenant_id AND p.proforma_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  allowed := (pro.status = 'Draft' AND p_status IN ('Issued', 'Cancelled'))
    OR (pro.status = 'Issued' AND p_status = 'Cancelled');
  IF NOT allowed THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  UPDATE app.proforma_invoices SET status = p_status, updated_at = now()
  WHERE id = pro.id
  RETURNING * INTO pro;

  IF pro.lead_id IS NOT NULL THEN
    SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = pro.lead_id;
  END IF;
  IF pro.quotation_id IS NOT NULL THEN
    SELECT q.quotation_code INTO linked_code FROM app.quotations AS q
    WHERE q.tenant_id = p_tenant_id AND q.id = pro.quotation_id;
  END IF;

  RETURN app.proforma_json(
    to_jsonb(pro) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'linked_quotation_code', linked_code
    ),
    true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_proformas_query(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_proforma_set_status(uuid, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.proforma_invoices FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proformas_query(uuid, jsonb, integer, integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proforma_set_status(uuid, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.proforma_invoices FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proformas_query(uuid, jsonb, integer, integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proforma_set_status(uuid, text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_proformas_query(uuid, jsonb, integer, integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_proforma_set_status(uuid, text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';