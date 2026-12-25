-- Tenant credit notes that correct issued tax invoices.
-- Scope: app.credit_notes, JSON helper, an immutability guard, and service-role-only
-- public.tenant_credit_note* RPCs used by the NestJS API after it resolves the tenant from a
-- verified administrator session.
-- Design notes:
--   * A credit note is issued immediately against one Issued tax invoice. Clients name only the
--     invoice, the credit amount, the reason and the document date. The tenant, number, customer,
--     currency, lead and invoice total are taken from the stored invoice.
--   * Every credit note receives a per-tenant unique number (CN-000001) under an advisory lock.
--   * Issued credit notes are immutable and are never deleted. There is no cancel in this slice.
--   * The issued credit amount must be greater than zero. The sum of Issued credit notes for one
--     invoice cannot exceed that invoice total. The invoice row is locked while this is checked.
--   * Payment status on tax invoices is still derived only from Received payments (ADR-006).
--     Credit notes are stored documents and a remaining-credit cap; they do not yet change
--     outstanding balances.
-- Rollback: drop the public.tenant_credit_note* functions, app.credit_note_json and
--   app.guard_credit_notes, then drop app.credit_notes. Rolling back deletes credit note rows.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 with explicit authorization,
--   after a rolled-back dry run. The dry run covered eligible invoices, empty list, numbering, remaining-credit
--   cap, over-credit and zero-amount refusal, immutability, search, service-role grants and cross-tenant isolation.
--   Verified after apply: table with forced RLS, service-role-only RPCs, empty credit-note list, and two eligible
--   issued invoices.

CREATE TABLE IF NOT EXISTS app.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  credit_note_number bigint NOT NULL,
  credit_note_code text GENERATED ALWAYS AS ('CN-' || lpad(credit_note_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  invoice_code text NOT NULL,
  customer_name text NOT NULL,
  credit_note_date date NOT NULL,
  currency text NOT NULL,
  invoice_total numeric(14, 2) NOT NULL,
  amount numeric(14, 2) NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'Issued',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT credit_notes_tenant_number_unique UNIQUE (tenant_id, credit_note_number),
  CONSTRAINT credit_notes_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT credit_notes_invoice_fk FOREIGN KEY (tenant_id, tax_invoice_id)
    REFERENCES app.tax_invoices (tenant_id, id),
  CONSTRAINT credit_notes_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT credit_notes_number_check CHECK (credit_note_number > 0),
  CONSTRAINT credit_notes_invoice_code_check CHECK (invoice_code ~ '^INV-[0-9]{1,12}$'),
  CONSTRAINT credit_notes_customer_check CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 160),
  CONSTRAINT credit_notes_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT credit_notes_invoice_total_check CHECK (invoice_total > 0 AND invoice_total < 1000000000000),
  CONSTRAINT credit_notes_amount_check CHECK (amount > 0 AND amount < 1000000000000),
  CONSTRAINT credit_notes_reason_check CHECK (char_length(btrim(reason)) BETWEEN 1 AND 2000),
  CONSTRAINT credit_notes_status_check CHECK (status = 'Issued'),
  CONSTRAINT credit_notes_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT credit_notes_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS credit_notes_tenant_created_idx
  ON app.credit_notes (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS credit_notes_tenant_invoice_idx
  ON app.credit_notes (tenant_id, tax_invoice_id);
CREATE INDEX IF NOT EXISTS credit_notes_tenant_lead_idx
  ON app.credit_notes (tenant_id, lead_id);
CREATE INDEX IF NOT EXISTS credit_notes_code_trgm_idx
  ON app.credit_notes USING gin (credit_note_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS credit_notes_invoice_code_trgm_idx
  ON app.credit_notes USING gin (invoice_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS credit_notes_customer_trgm_idx
  ON app.credit_notes USING gin (customer_name extensions.gin_trgm_ops);

ALTER TABLE app.credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.credit_notes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS credit_notes_tenant_isolation ON app.credit_notes;
CREATE POLICY credit_notes_tenant_isolation ON app.credit_notes
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.credit_notes FROM PUBLIC;

-- Issued credit notes never change and rows are never deleted.
CREATE OR REPLACE FUNCTION app.guard_credit_notes()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'credit notes cannot be deleted' USING ERRCODE = '23514';
  END IF;
  RAISE EXCEPTION 'issued credit notes are immutable' USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS credit_notes_guard ON app.credit_notes;
CREATE TRIGGER credit_notes_guard
  BEFORE UPDATE OR DELETE ON app.credit_notes
  FOR EACH ROW EXECUTE FUNCTION app.guard_credit_notes();

REVOKE ALL ON FUNCTION app.guard_credit_notes() FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.credit_note_money(value numeric)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(to_char(value, 'FM999999999990.00'));
$$;

REVOKE ALL ON FUNCTION app.credit_note_money(numeric) FROM PUBLIC;

-- row_json keys: every app.credit_notes column, plus lead_code, lead_first and lead_last.
CREATE OR REPLACE FUNCTION app.credit_note_json(row_json jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'credit_note_code',
    'taxInvoiceCode', row_json ->> 'invoice_code',
    'leadCode', row_json ->> 'lead_code',
    'leadName', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
    'customerName', row_json ->> 'customer_name',
    'creditNoteDate', row_json ->> 'credit_note_date',
    'currency', row_json ->> 'currency',
    'invoiceTotal', app.credit_note_money((row_json ->> 'invoice_total')::numeric),
    'amount', app.credit_note_money((row_json ->> 'amount')::numeric),
    'reason', row_json ->> 'reason',
    'status', row_json ->> 'status',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

REVOKE ALL ON FUNCTION app.credit_note_json(jsonb) FROM PUBLIC;

-- Issued tax invoices that still have remaining credit. Remaining is invoice total minus Issued
-- credit notes. Payment receipts do not change this remaining amount.
CREATE OR REPLACE FUNCTION public.tenant_credit_notes_eligible_invoices(
  p_tenant_id uuid,
  p_limit integer,
  p_offset integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  row_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  WITH credited AS (
    SELECT tax_invoice_id, coalesce(sum(amount), 0) AS credited
    FROM app.credit_notes
    WHERE tenant_id = p_tenant_id AND status = 'Issued'
    GROUP BY tax_invoice_id
  ),
  eligible AS (
    SELECT
      ti.invoice_code,
      ti.customer_name,
      ti.invoice_date,
      ti.currency,
      ti.total,
      coalesce(c.credited, 0) AS credited,
      ti.total - coalesce(c.credited, 0) AS remaining,
      l.lead_code,
      ti.created_at,
      ti.invoice_number
    FROM app.tax_invoices AS ti
    JOIN app.leads AS l ON l.tenant_id = ti.tenant_id AND l.id = ti.lead_id
    LEFT JOIN credited AS c ON c.tax_invoice_id = ti.id
    WHERE ti.tenant_id = p_tenant_id
      AND ti.status = 'Issued'
      AND ti.total - coalesce(c.credited, 0) > 0
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM eligible),
    'items', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'code', e.invoice_code,
            'customerName', e.customer_name,
            'invoiceDate', e.invoice_date,
            'currency', e.currency,
            'total', app.credit_note_money(e.total),
            'credited', app.credit_note_money(e.credited),
            'remaining', app.credit_note_money(e.remaining),
            'leadCode', e.lead_code,
            'status', 'Issued'
          )
          ORDER BY e.invoice_number DESC
        ),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM eligible ORDER BY invoice_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS e
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Issues a credit note. The number is assigned here, never accepted from the client.
CREATE OR REPLACE FUNCTION public.tenant_credit_note_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_credit_note jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  invoice app.tax_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  next_number bigint;
  created app.credit_notes%ROWTYPE;
  invoice_code_text text := nullif(btrim(coalesce(p_credit_note ->> 'taxInvoiceCode', '')), '');
  amount_text text := nullif(btrim(coalesce(p_credit_note ->> 'amount', '')), '');
  reason_text text := nullif(btrim(coalesce(p_credit_note ->> 'reason', '')), '');
  date_text text := nullif(btrim(coalesce(p_credit_note ->> 'creditNoteDate', '')), '');
  credit_amount numeric;
  credited numeric;
BEGIN
  IF p_tenant_id IS NULL OR p_credit_note IS NULL OR jsonb_typeof(p_credit_note) <> 'object' THEN
    RAISE EXCEPTION 'invalid_credit_note' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  IF invoice_code_text IS NULL OR invoice_code_text !~ '^INV-[0-9]{1,12}$' THEN
    RAISE EXCEPTION 'invalid_invoice' USING ERRCODE = '23503';
  END IF;
  IF date_text IS NULL OR date_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
    RAISE EXCEPTION 'invalid_date' USING ERRCODE = '22023';
  END IF;
  IF amount_text IS NULL OR amount_text !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' THEN
    RAISE EXCEPTION 'invalid_amount' USING ERRCODE = '22023';
  END IF;
  credit_amount := amount_text::numeric;
  IF credit_amount <= 0 THEN
    RAISE EXCEPTION 'invalid_amount' USING ERRCODE = '22023';
  END IF;
  IF reason_text IS NULL OR char_length(reason_text) > 2000 THEN
    RAISE EXCEPTION 'invalid_reason' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO invoice
  FROM app.tax_invoices AS ti
  WHERE ti.tenant_id = p_tenant_id AND ti.invoice_code = invoice_code_text
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_invoice' USING ERRCODE = '23503';
  END IF;
  IF invoice.status <> 'Issued' THEN
    RAISE EXCEPTION 'invoice_cancelled' USING ERRCODE = '23514';
  END IF;

  SELECT coalesce(sum(amount), 0) INTO credited
  FROM app.credit_notes
  WHERE tenant_id = p_tenant_id AND tax_invoice_id = invoice.id AND status = 'Issued';
  IF credit_amount > invoice.total - credited THEN
    RAISE EXCEPTION 'credit_exceeds_remaining' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO lead_row
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.id = invoice.lead_id;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.credit_notes:' || p_tenant_id::text, 0));
  SELECT coalesce(max(credit_note_number), 0) + 1 INTO next_number
  FROM app.credit_notes WHERE tenant_id = p_tenant_id;

  INSERT INTO app.credit_notes (
    tenant_id, credit_note_number, tax_invoice_id, lead_id, invoice_code, customer_name,
    credit_note_date, currency, invoice_total, amount, reason, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    invoice.id,
    invoice.lead_id,
    invoice.invoice_code,
    invoice.customer_name,
    date_text::date,
    invoice.currency,
    invoice.total,
    credit_amount,
    reason_text,
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.credit_note_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    )
  );
END;
$$;

-- Server-side search and filters.
-- Filters: search (credit note code, invoice code, customer, reason, owner, lead code),
-- taxInvoiceCode, leadCode, status, from, to (credit note date).
CREATE OR REPLACE FUNCTION public.tenant_credit_notes_query(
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
  f_invoice text := nullif(filters ->> 'taxInvoiceCode', '');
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
    SELECT
      c.*,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last
    FROM app.credit_notes AS c
    JOIN app.leads AS l ON l.tenant_id = c.tenant_id AND l.id = c.lead_id
    WHERE c.tenant_id = p_tenant_id
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_invoice IS NULL OR b.invoice_code = f_invoice)
      AND (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_status IS NULL OR b.status = f_status)
      AND (f_from IS NULL OR b.credit_note_date >= f_from)
      AND (f_to IS NULL OR b.credit_note_date <= f_to)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.credit_note_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.reason ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.owner_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.lead_code, '') ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(
        jsonb_agg(app.credit_note_json(to_jsonb(pg)) ORDER BY pg.created_at DESC, pg.credit_note_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, credit_note_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_credit_notes_eligible_invoices(uuid, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_credit_note_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_credit_notes_query(uuid, jsonb, integer, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.credit_notes FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_credit_notes_eligible_invoices(uuid, integer, integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_credit_note_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_credit_notes_query(uuid, jsonb, integer, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.credit_notes FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_credit_notes_eligible_invoices(uuid, integer, integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_credit_note_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_credit_notes_query(uuid, jsonb, integer, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_credit_notes_eligible_invoices(uuid, integer, integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_credit_note_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_credit_notes_query(uuid, jsonb, integer, integer) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
