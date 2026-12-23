-- Tenant tax invoices, e-invoice registrations, and invoice-linked payments.
-- Scope: app.tax_invoices, app.e_invoices, app.payments.tax_invoice_id, generated search codes,
-- derived payment status helpers, and service-role-only public.tenant_* RPCs used by the NestJS
-- API after it resolves the tenant from a verified administrator session.
-- Design notes:
--   * Every tax invoice is linked to exactly one lead and receives a per-tenant unique number
--     (INV-000001). Issued invoices are immutable; corrections are credit notes (not in this file).
--   * An e-invoice registration snapshots the issued invoice (number, customer, total, currency)
--     and keeps one active registration per tax invoice.
--   * Payment status is never stored on the invoice. It is derived from Received payments that
--     are linked to the invoice, so an invoice can never disagree with its payments.
-- Rollback: drop the public.tenant_tax_invoice*/tenant_e_invoice* functions, restore the 0030
-- payment functions, drop payments_tax_invoice_fk and payments.tax_invoice_id, then drop
-- app.e_invoices and app.tax_invoices and the app.* helpers added here. Rolling back deletes
-- invoice and e-invoice rows.
-- Deployment: NOT yet applied to Supabase project dsrkpowffwtmfcwelkwa. Requires explicit approval.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

ALTER TABLE app.leads
  ADD COLUMN IF NOT EXISTS lead_code text
  GENERATED ALWAYS AS ('LD-' || lpad(lead_number::text, 6, '0')) STORED;

CREATE TABLE IF NOT EXISTS app.tax_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  invoice_number bigint NOT NULL,
  invoice_code text GENERATED ALWAYS AS ('INV-' || lpad(invoice_number::text, 6, '0')) STORED,
  lead_id uuid NOT NULL,
  customer_name text NOT NULL,
  invoice_date date NOT NULL,
  due_date date,
  currency text NOT NULL DEFAULT 'INR',
  subtotal numeric(14, 2) NOT NULL,
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0,
  total numeric(14, 2) NOT NULL,
  status text NOT NULL DEFAULT 'Issued',
  notes text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '[]'::jsonb,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tax_invoices_tenant_number_unique UNIQUE (tenant_id, invoice_number),
  CONSTRAINT tax_invoices_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT tax_invoices_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT tax_invoices_number_check CHECK (invoice_number > 0),
  CONSTRAINT tax_invoices_customer_check CHECK (char_length(btrim(customer_name)) BETWEEN 1 AND 160),
  CONSTRAINT tax_invoices_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT tax_invoices_subtotal_check CHECK (subtotal >= 0 AND subtotal < 1000000000000),
  CONSTRAINT tax_invoices_tax_check CHECK (tax_amount >= 0 AND tax_amount < 1000000000000),
  CONSTRAINT tax_invoices_total_check CHECK (total > 0 AND total = subtotal + tax_amount),
  CONSTRAINT tax_invoices_due_check CHECK (due_date IS NULL OR due_date >= invoice_date),
  CONSTRAINT tax_invoices_status_check CHECK (status IN ('Issued', 'Cancelled')),
  CONSTRAINT tax_invoices_notes_check CHECK (char_length(notes) <= 2000),
  CONSTRAINT tax_invoices_details_check CHECK (
    jsonb_typeof(details) = 'array' AND pg_column_size(details) <= 65536
  ),
  CONSTRAINT tax_invoices_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT tax_invoices_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS tax_invoices_tenant_created_idx
  ON app.tax_invoices (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS tax_invoices_tenant_lead_idx
  ON app.tax_invoices (tenant_id, lead_id);
CREATE INDEX IF NOT EXISTS tax_invoices_code_trgm_idx
  ON app.tax_invoices USING gin (invoice_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS tax_invoices_customer_trgm_idx
  ON app.tax_invoices USING gin (customer_name extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS leads_code_trgm_idx
  ON app.leads USING gin (lead_code extensions.gin_trgm_ops);

CREATE TABLE IF NOT EXISTS app.e_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  e_invoice_number bigint NOT NULL,
  e_invoice_code text GENERATED ALWAYS AS ('EI-' || lpad(e_invoice_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  invoice_code text NOT NULL,
  customer_name text NOT NULL,
  total numeric(14, 2) NOT NULL,
  currency text NOT NULL,
  irn text,
  ack_number text,
  ack_date date,
  status text NOT NULL DEFAULT 'Registered',
  notes text NOT NULL DEFAULT '',
  cancelled_at timestamptz,
  cancel_reason text,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT e_invoices_tenant_number_unique UNIQUE (tenant_id, e_invoice_number),
  CONSTRAINT e_invoices_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT e_invoices_tax_invoice_fk FOREIGN KEY (tenant_id, tax_invoice_id)
    REFERENCES app.tax_invoices (tenant_id, id),
  CONSTRAINT e_invoices_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT e_invoices_number_check CHECK (e_invoice_number > 0),
  CONSTRAINT e_invoices_total_check CHECK (total > 0),
  CONSTRAINT e_invoices_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT e_invoices_irn_check CHECK (irn IS NULL OR irn ~ '^[0-9a-f]{64}$'),
  CONSTRAINT e_invoices_ack_number_check CHECK (
    ack_number IS NULL OR char_length(ack_number) BETWEEN 1 AND 40
  ),
  CONSTRAINT e_invoices_status_check CHECK (status IN ('Registered', 'Cancelled')),
  CONSTRAINT e_invoices_notes_check CHECK (char_length(notes) <= 2000),
  CONSTRAINT e_invoices_cancel_check CHECK (
    (status = 'Cancelled' AND cancelled_at IS NOT NULL AND char_length(btrim(coalesce(cancel_reason, ''))) BETWEEN 1 AND 300)
    OR (status = 'Registered' AND cancelled_at IS NULL AND cancel_reason IS NULL)
  ),
  CONSTRAINT e_invoices_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT e_invoices_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

-- One active registration per tax invoice, and an IRN can be active only once per tenant.
CREATE UNIQUE INDEX IF NOT EXISTS e_invoices_one_active_per_invoice
  ON app.e_invoices (tenant_id, tax_invoice_id) WHERE status = 'Registered';
CREATE UNIQUE INDEX IF NOT EXISTS e_invoices_active_irn_unique
  ON app.e_invoices (tenant_id, irn) WHERE irn IS NOT NULL AND status = 'Registered';
CREATE INDEX IF NOT EXISTS e_invoices_tenant_created_idx
  ON app.e_invoices (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS e_invoices_tenant_lead_idx
  ON app.e_invoices (tenant_id, lead_id);
CREATE INDEX IF NOT EXISTS e_invoices_code_trgm_idx
  ON app.e_invoices USING gin (e_invoice_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS e_invoices_invoice_code_trgm_idx
  ON app.e_invoices USING gin (invoice_code extensions.gin_trgm_ops);

ALTER TABLE app.payments ADD COLUMN IF NOT EXISTS tax_invoice_id uuid;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_tax_invoice_fk') THEN
    ALTER TABLE app.payments
      ADD CONSTRAINT payments_tax_invoice_fk FOREIGN KEY (tenant_id, tax_invoice_id)
      REFERENCES app.tax_invoices (tenant_id, id);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS payments_tenant_tax_invoice_idx
  ON app.payments (tenant_id, tax_invoice_id) WHERE tax_invoice_id IS NOT NULL;

ALTER TABLE app.tax_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.tax_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE app.e_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.e_invoices FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tax_invoices_tenant_isolation ON app.tax_invoices;
CREATE POLICY tax_invoices_tenant_isolation ON app.tax_invoices
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

DROP POLICY IF EXISTS e_invoices_tenant_isolation ON app.e_invoices;
CREATE POLICY e_invoices_tenant_isolation ON app.e_invoices
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.tax_invoices FROM PUBLIC;
REVOKE ALL ON app.e_invoices FROM PUBLIC;

-- Issued-document history is preserved: rows are never deleted, issued invoice content never
-- changes, and an e-invoice can only move from Registered to Cancelled.
CREATE OR REPLACE FUNCTION app.guard_issued_documents()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'issued documents cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'tax_invoices' THEN
    -- Generated columns are not yet computed in a BEFORE trigger, so they are excluded.
    IF (to_jsonb(NEW) - 'status' - 'updated_at' - 'invoice_code')
       IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at' - 'invoice_code') THEN
      RAISE EXCEPTION 'issued tax invoices are immutable' USING ERRCODE = '23514';
    END IF;
  ELSE
    IF (to_jsonb(NEW) - 'status' - 'cancelled_at' - 'cancel_reason' - 'updated_at' - 'e_invoice_code')
       IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'cancelled_at' - 'cancel_reason' - 'updated_at' - 'e_invoice_code')
       OR (OLD.status = 'Cancelled' AND NEW.status <> 'Cancelled') THEN
      RAISE EXCEPTION 'e-invoice registrations are immutable except for cancellation' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tax_invoices_guard ON app.tax_invoices;
CREATE TRIGGER tax_invoices_guard
  BEFORE UPDATE OR DELETE ON app.tax_invoices
  FOR EACH ROW EXECUTE FUNCTION app.guard_issued_documents();

DROP TRIGGER IF EXISTS e_invoices_guard ON app.e_invoices;
CREATE TRIGGER e_invoices_guard
  BEFORE UPDATE OR DELETE ON app.e_invoices
  FOR EACH ROW EXECUTE FUNCTION app.guard_issued_documents();

REVOKE ALL ON FUNCTION app.guard_issued_documents() FROM PUBLIC;

-- Escapes LIKE wildcards so user search text is matched literally.
CREATE OR REPLACE FUNCTION app.escape_like(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT replace(replace(replace(value, '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- Payment state derived from Received payments. Never stored on the invoice.
CREATE OR REPLACE FUNCTION app.invoice_payment_json(
  p_total numeric,
  p_paid numeric,
  p_due date,
  p_today date
)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'status', CASE
      WHEN p_paid >= p_total THEN 'Paid'
      WHEN p_paid > 0 THEN 'Partially paid'
      ELSE 'Unpaid'
    END,
    'paid', round(p_paid, 2)::text,
    'outstanding', round(greatest(p_total - p_paid, 0), 2)::text,
    'overdue', (p_paid < p_total AND p_due IS NOT NULL AND p_due < p_today)
  );
$$;

-- row_json keys: every app.tax_invoices column, plus lead_code, lead_first, lead_last, lead_org,
-- lead_email, paid, ei_code, ei_status.
CREATE OR REPLACE FUNCTION app.tax_invoice_json(row_json jsonb, p_today date, include_details boolean)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'invoice_code',
    'leadCode', row_json ->> 'lead_code',
    'leadName', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
    'leadOrganization', coalesce(row_json ->> 'lead_org', ''),
    'leadEmail', coalesce(row_json ->> 'lead_email', ''),
    'customerName', row_json ->> 'customer_name',
    'invoiceDate', row_json ->> 'invoice_date',
    'dueDate', row_json -> 'due_date',
    'currency', row_json ->> 'currency',
    'subtotal', row_json ->> 'subtotal',
    'taxAmount', row_json ->> 'tax_amount',
    'total', row_json ->> 'total',
    'status', row_json ->> 'status',
    'notes', row_json ->> 'notes',
    'details', CASE WHEN include_details THEN row_json -> 'details' ELSE '[]'::jsonb END,
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at',
    'payment', app.invoice_payment_json(
      (row_json ->> 'total')::numeric,
      coalesce((row_json ->> 'paid')::numeric, 0),
      (row_json ->> 'due_date')::date,
      p_today
    ),
    'eInvoice', CASE
      WHEN row_json ->> 'ei_code' IS NULL THEN 'null'::jsonb
      ELSE jsonb_build_object('code', row_json ->> 'ei_code', 'status', row_json ->> 'ei_status')
    END
  );
$$;

-- row_json keys: every app.e_invoices column, plus lead_code, lead_first, lead_last, lead_org,
-- lead_email, invoice_date, due_date, paid.
CREATE OR REPLACE FUNCTION app.e_invoice_json(row_json jsonb, p_today date)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'e_invoice_code',
    'status', row_json ->> 'status',
    'irn', row_json -> 'irn',
    'ackNumber', row_json -> 'ack_number',
    'ackDate', row_json -> 'ack_date',
    'notes', row_json ->> 'notes',
    'cancelledAt', row_json -> 'cancelled_at',
    'cancelReason', row_json -> 'cancel_reason',
    'customerName', row_json ->> 'customer_name',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at',
    'taxInvoice', jsonb_build_object(
      'code', row_json ->> 'invoice_code',
      'date', row_json ->> 'invoice_date',
      'dueDate', row_json -> 'due_date',
      'total', row_json ->> 'total',
      'currency', row_json ->> 'currency'
    ),
    'lead', jsonb_build_object(
      'code', row_json ->> 'lead_code',
      'name', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
      'organization', coalesce(row_json ->> 'lead_org', ''),
      'email', coalesce(row_json ->> 'lead_email', '')
    ),
    'payment', app.invoice_payment_json(
      (row_json ->> 'total')::numeric,
      coalesce((row_json ->> 'paid')::numeric, 0),
      (row_json ->> 'due_date')::date,
      p_today
    )
  );
$$;

CREATE OR REPLACE FUNCTION app.payment_json(row_json jsonb, lead_code text, invoice_code text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT app.payment_json(row_json, lead_code) || jsonb_build_object('taxInvoiceCode', invoice_code);
$$;

REVOKE ALL ON FUNCTION app.escape_like(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.invoice_payment_json(numeric, numeric, date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.tax_invoice_json(jsonb, date, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.e_invoice_json(jsonb, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.payment_json(jsonb, text, text) FROM PUBLIC;

-- Tax invoice creation. The invoice number is issued here, never accepted from the client.
CREATE OR REPLACE FUNCTION public.tenant_tax_invoice_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_invoice jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  lead_row app.leads%ROWTYPE;
  next_number bigint;
  created app.tax_invoices%ROWTYPE;
  lead_code_text text := p_invoice ->> 'leadCode';
  customer text;
BEGIN
  IF p_tenant_id IS NULL OR p_invoice IS NULL OR jsonb_typeof(p_invoice) <> 'object' THEN
    RAISE EXCEPTION 'invalid_invoice' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO lead_row
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
  END IF;

  customer := nullif(btrim(coalesce(p_invoice ->> 'customerName', '')), '');
  IF customer IS NULL THEN
    customer := coalesce(
      nullif(btrim(lead_row.organization), ''),
      nullif(btrim(lead_row.first_name || ' ' || lead_row.last_name), '')
    );
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.tax_invoices:' || p_tenant_id::text, 0));
  SELECT coalesce(max(invoice_number), 0) + 1 INTO next_number
  FROM app.tax_invoices WHERE tenant_id = p_tenant_id;

  INSERT INTO app.tax_invoices (
    tenant_id, invoice_number, lead_id, customer_name, invoice_date, due_date, currency,
    subtotal, tax_amount, total, notes, details, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    lead_row.id,
    customer,
    (p_invoice ->> 'invoiceDate')::date,
    nullif(p_invoice ->> 'dueDate', '')::date,
    coalesce(nullif(p_invoice ->> 'currency', ''), 'INR'),
    (p_invoice ->> 'subtotal')::numeric,
    coalesce((p_invoice ->> 'taxAmount')::numeric, 0),
    (p_invoice ->> 'subtotal')::numeric + coalesce((p_invoice ->> 'taxAmount')::numeric, 0),
    coalesce(p_invoice ->> 'notes', ''),
    coalesce(p_invoice -> 'details', '[]'::jsonb),
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.tax_invoice_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'paid', 0
    ),
    (now() AT TIME ZONE 'UTC')::date,
    true
  );
END;
$$;

-- Server-side search and filters for tax invoices.
-- Filters: search, leadCode, status, paymentStatus, eInvoice (with|without), eligible (true limits to
-- Issued invoices without an active e-invoice), from, to (invoice date), includeDetails, timezone.
CREATE OR REPLACE FUNCTION public.tenant_tax_invoices_query(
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
  tz text := 'UTC';
  today date;
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  f_lead text := nullif(filters ->> 'leadCode', '');
  f_status text := nullif(filters ->> 'status', '');
  f_payment text := nullif(filters ->> 'paymentStatus', '');
  f_einvoice text := nullif(filters ->> 'eInvoice', '');
  f_eligible boolean := coalesce((filters ->> 'eligible')::boolean, false);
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
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = filters ->> 'timezone') THEN
    tz := filters ->> 'timezone';
  END IF;
  today := (now() AT TIME ZONE tz)::date;
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT
      ti.*,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      l.email AS lead_email,
      coalesce(paid.amount, 0) AS paid,
      ei.e_invoice_code AS ei_code,
      ei.status AS ei_status
    FROM app.tax_invoices AS ti
    JOIN app.leads AS l ON l.tenant_id = ti.tenant_id AND l.id = ti.lead_id
    LEFT JOIN LATERAL (
      SELECT sum(p.amount) AS amount
      FROM app.payments AS p
      WHERE p.tenant_id = ti.tenant_id AND p.tax_invoice_id = ti.id AND p.status = 'Received'
    ) AS paid ON true
    LEFT JOIN LATERAL (
      SELECT e.e_invoice_code, e.status
      FROM app.e_invoices AS e
      WHERE e.tenant_id = ti.tenant_id AND e.tax_invoice_id = ti.id AND e.status = 'Registered'
      LIMIT 1
    ) AS ei ON true
    WHERE ti.tenant_id = p_tenant_id
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_status IS NULL OR b.status = f_status)
      AND (f_from IS NULL OR b.invoice_date >= f_from)
      AND (f_to IS NULL OR b.invoice_date <= f_to)
      AND (
        f_payment IS NULL
        OR (f_payment = 'Paid' AND b.paid >= b.total)
        OR (f_payment = 'Partially paid' AND b.paid > 0 AND b.paid < b.total)
        OR (f_payment = 'Unpaid' AND b.paid = 0)
        OR (f_payment = 'Overdue' AND b.paid < b.total AND b.due_date IS NOT NULL AND b.due_date < today)
      )
      AND (f_einvoice IS NULL OR (f_einvoice = 'with' AND b.ei_code IS NOT NULL) OR (f_einvoice = 'without' AND b.ei_code IS NULL))
      AND (NOT f_eligible OR (b.status = 'Issued' AND b.ei_code IS NULL))
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_org ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_email ILIKE '%' || app.escape_like(t.term) || '%'
          OR (b.lead_first || ' ' || b.lead_last) ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.ei_code, '') ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(
        jsonb_agg(app.tax_invoice_json(to_jsonb(pg), today, f_details) ORDER BY pg.created_at DESC, pg.invoice_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, invoice_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Registers an e-invoice against an issued tax invoice. The invoice, its lead, and its payment
-- state are resolved here from the database; the client only names the tax invoice.
CREATE OR REPLACE FUNCTION public.tenant_e_invoice_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_payload jsonb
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
  created app.e_invoices%ROWTYPE;
  paid_amount numeric;
BEGIN
  IF p_tenant_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_e_invoice' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO invoice
  FROM app.tax_invoices AS ti
  WHERE ti.tenant_id = p_tenant_id AND ti.invoice_code = p_payload ->> 'taxInvoiceCode'
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF invoice.status <> 'Issued' THEN
    RAISE EXCEPTION 'invoice_not_issued' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM app.e_invoices AS e
    WHERE e.tenant_id = p_tenant_id AND e.tax_invoice_id = invoice.id AND e.status = 'Registered'
  ) THEN
    RAISE EXCEPTION 'e_invoice_exists' USING ERRCODE = '23505';
  END IF;

  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = invoice.lead_id;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.e_invoices:' || p_tenant_id::text, 0));
  SELECT coalesce(max(e_invoice_number), 0) + 1 INTO next_number
  FROM app.e_invoices WHERE tenant_id = p_tenant_id;

  INSERT INTO app.e_invoices (
    tenant_id, e_invoice_number, tax_invoice_id, lead_id, invoice_code, customer_name, total,
    currency, irn, ack_number, ack_date, notes, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    invoice.id,
    invoice.lead_id,
    invoice.invoice_code,
    invoice.customer_name,
    invoice.total,
    invoice.currency,
    nullif(p_payload ->> 'irn', ''),
    nullif(p_payload ->> 'ackNumber', ''),
    nullif(p_payload ->> 'ackDate', '')::date,
    coalesce(p_payload ->> 'notes', ''),
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  SELECT coalesce(sum(p.amount), 0) INTO paid_amount
  FROM app.payments AS p
  WHERE p.tenant_id = p_tenant_id AND p.tax_invoice_id = invoice.id AND p.status = 'Received';

  RETURN app.e_invoice_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'invoice_date', invoice.invoice_date,
      'due_date', invoice.due_date,
      'paid', paid_amount
    ),
    (now() AT TIME ZONE 'UTC')::date
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_e_invoice_cancel(
  p_tenant_id uuid,
  p_code text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target app.e_invoices%ROWTYPE;
  invoice app.tax_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  paid_amount numeric;
BEGIN
  IF p_tenant_id IS NULL OR char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'invalid_e_invoice' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO target
  FROM app.e_invoices AS e
  WHERE e.tenant_id = p_tenant_id AND e.e_invoice_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF target.status <> 'Registered' THEN
    RAISE EXCEPTION 'e_invoice_not_active' USING ERRCODE = '23514';
  END IF;

  UPDATE app.e_invoices AS e
  SET status = 'Cancelled', cancelled_at = now(), cancel_reason = btrim(p_reason), updated_at = now()
  WHERE e.id = target.id
  RETURNING e.* INTO target;

  SELECT * INTO invoice FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.id = target.tax_invoice_id;
  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = target.lead_id;
  SELECT coalesce(sum(p.amount), 0) INTO paid_amount
  FROM app.payments AS p
  WHERE p.tenant_id = p_tenant_id AND p.tax_invoice_id = invoice.id AND p.status = 'Received';

  RETURN app.e_invoice_json(
    to_jsonb(target) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'invoice_date', invoice.invoice_date,
      'due_date', invoice.due_date,
      'paid', paid_amount
    ),
    (now() AT TIME ZONE 'UTC')::date
  );
END;
$$;

-- Server-side search, filters, summary, and paging for e-invoices.
-- Filters: search (e-invoice number, tax invoice number, lead ID, customer, lead contact, IRN,
-- acknowledgement), status, paymentStatus, owner, leadCode, from, to (registration date), timezone.
CREATE OR REPLACE FUNCTION public.tenant_e_invoices_query(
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
  tz text := 'UTC';
  today date;
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  f_status text := nullif(filters ->> 'status', '');
  f_payment text := nullif(filters ->> 'paymentStatus', '');
  f_owner text := nullif(filters ->> 'owner', '');
  f_lead text := nullif(filters ->> 'leadCode', '');
  f_from date := nullif(filters ->> 'from', '')::date;
  f_to date := nullif(filters ->> 'to', '')::date;
  row_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = filters ->> 'timezone') THEN
    tz := filters ->> 'timezone';
  END IF;
  today := (now() AT TIME ZONE tz)::date;
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT
      e.*,
      ti.invoice_date,
      ti.due_date,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      l.email AS lead_email,
      coalesce(paid.amount, 0) AS paid
    FROM app.e_invoices AS e
    JOIN app.tax_invoices AS ti ON ti.tenant_id = e.tenant_id AND ti.id = e.tax_invoice_id
    JOIN app.leads AS l ON l.tenant_id = e.tenant_id AND l.id = e.lead_id
    LEFT JOIN LATERAL (
      SELECT sum(p.amount) AS amount
      FROM app.payments AS p
      WHERE p.tenant_id = e.tenant_id AND p.tax_invoice_id = e.tax_invoice_id AND p.status = 'Received'
    ) AS paid ON true
    WHERE e.tenant_id = p_tenant_id
  ),
  options AS (
    SELECT owner_ref, max(owner_name) AS owner_name FROM base GROUP BY owner_ref
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_status IS NULL OR b.status = f_status)
      AND (f_owner IS NULL OR b.owner_ref = f_owner)
      AND (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_from IS NULL OR (b.created_at AT TIME ZONE tz)::date >= f_from)
      AND (f_to IS NULL OR (b.created_at AT TIME ZONE tz)::date <= f_to)
      AND (
        f_payment IS NULL
        OR (f_payment = 'Paid' AND b.paid >= b.total)
        OR (f_payment = 'Partially paid' AND b.paid > 0 AND b.paid < b.total)
        OR (f_payment = 'Unpaid' AND b.paid = 0)
        OR (f_payment = 'Overdue' AND b.paid < b.total AND b.due_date IS NOT NULL AND b.due_date < today)
      )
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.e_invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_org ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_email ILIKE '%' || app.escape_like(t.term) || '%'
          OR (b.lead_first || ' ' || b.lead_last) ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.irn, '') ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.ack_number, '') ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'summary', jsonb_build_object(
      'registeredCount', (SELECT count(*) FROM filtered WHERE status = 'Registered'),
      'cancelledCount', (SELECT count(*) FROM filtered WHERE status = 'Cancelled'),
      'paidCount', (SELECT count(*) FROM filtered WHERE status = 'Registered' AND paid >= total),
      'awaitingCount', (SELECT count(*) FROM filtered WHERE status = 'Registered' AND paid < total),
      'overdueCount', (
        SELECT count(*) FROM filtered
        WHERE status = 'Registered' AND paid < total AND due_date IS NOT NULL AND due_date < today
      ),
      'registeredValue', (SELECT coalesce(sum(total), 0)::text FROM filtered WHERE status = 'Registered'),
      'paidValue', (SELECT coalesce(sum(least(paid, total)), 0)::text FROM filtered WHERE status = 'Registered'),
      'outstandingValue', (SELECT coalesce(sum(greatest(total - paid, 0)), 0)::text FROM filtered WHERE status = 'Registered'),
      'currency', (SELECT CASE WHEN count(DISTINCT currency) = 1 THEN min(currency) END FROM filtered WHERE status = 'Registered')
    ),
    'filterOptions', jsonb_build_object(
      'owners', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('ref', o.owner_ref, 'name', o.owner_name) ORDER BY o.owner_name), '[]'::jsonb)
        FROM options AS o
      )
    ),
    'items', (
      SELECT coalesce(
        jsonb_agg(app.e_invoice_json(to_jsonb(pg), today) ORDER BY pg.created_at DESC, pg.e_invoice_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, e_invoice_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Payments: now optionally linked to a tax invoice. A Received payment can never push the invoice
-- past its total, and a linked payment always belongs to the invoice's lead.
CREATE OR REPLACE FUNCTION public.tenant_payments_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  RETURN (
    SELECT coalesce(
      jsonb_agg(
        app.payment_json(to_jsonb(p), l.lead_code, ti.invoice_code)
        ORDER BY p.created_at DESC, p.payment_number DESC
      ),
      '[]'::jsonb
    )
    FROM app.payments AS p
    LEFT JOIN app.leads AS l ON l.tenant_id = p.tenant_id AND l.id = p.lead_id
    LEFT JOIN app.tax_invoices AS ti ON ti.tenant_id = p.tenant_id AND ti.id = p.tax_invoice_id
    WHERE p.tenant_id = p_tenant_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_payment_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_payment jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_number bigint;
  linked_lead_id uuid;
  linked_lead_code text := nullif(p_payment ->> 'leadCode', '');
  linked_invoice app.tax_invoices%ROWTYPE;
  has_invoice boolean := false;
  paid_amount numeric;
  new_amount numeric := coalesce((p_payment ->> 'amount')::numeric, 0);
  created app.payments%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_payment IS NULL OR jsonb_typeof(p_payment) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payment' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  IF nullif(p_payment ->> 'taxInvoiceCode', '') IS NOT NULL THEN
    SELECT * INTO linked_invoice
    FROM app.tax_invoices AS ti
    WHERE ti.tenant_id = p_tenant_id AND ti.invoice_code = p_payment ->> 'taxInvoiceCode'
    FOR UPDATE;
    IF NOT FOUND OR linked_invoice.status <> 'Issued' THEN
      RAISE EXCEPTION 'invalid_payment' USING ERRCODE = '23503';
    END IF;
    has_invoice := true;
    SELECT l.id, l.lead_code INTO linked_lead_id, linked_lead_code
    FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = linked_invoice.lead_id;
    IF nullif(p_payment ->> 'leadCode', '') IS NOT NULL
       AND p_payment ->> 'leadCode' <> linked_lead_code THEN
      RAISE EXCEPTION 'invoice_lead_mismatch' USING ERRCODE = '23514';
    END IF;
    SELECT coalesce(sum(p.amount), 0) INTO paid_amount
    FROM app.payments AS p
    WHERE p.tenant_id = p_tenant_id AND p.tax_invoice_id = linked_invoice.id AND p.status = 'Received';
    IF new_amount > linked_invoice.total - paid_amount THEN
      RAISE EXCEPTION 'exceeds_outstanding' USING ERRCODE = '23514';
    END IF;
  ELSIF linked_lead_code IS NOT NULL THEN
    SELECT l.id INTO linked_lead_id
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id AND l.lead_code = linked_lead_code;
    IF linked_lead_id IS NULL THEN
      RAISE EXCEPTION 'invalid_payment' USING ERRCODE = '22023';
    END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.payments:' || p_tenant_id::text, 0));
  SELECT coalesce(max(payment_number), 0) + 1 INTO next_number
  FROM app.payments WHERE tenant_id = p_tenant_id;

  INSERT INTO app.payments (
    tenant_id, payment_number, name, detail, owner_ref, owner_name, amount, lead_id, tax_invoice_id
  )
  VALUES (
    p_tenant_id,
    next_number,
    p_payment ->> 'name',
    coalesce(p_payment ->> 'detail', ''),
    p_owner_ref,
    p_owner_name,
    new_amount,
    linked_lead_id,
    CASE WHEN has_invoice THEN linked_invoice.id ELSE NULL END
  )
  RETURNING * INTO created;
  RETURN app.payment_json(
    to_jsonb(created),
    linked_lead_code,
    CASE WHEN has_invoice THEN linked_invoice.invoice_code ELSE NULL END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_payment_update(
  p_tenant_id uuid,
  p_code text,
  p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target_number bigint;
  current_row app.payments%ROWTYPE;
  updated app.payments%ROWTYPE;
  linked_invoice app.tax_invoices%ROWTYPE;
  linked_lead_code text;
  paid_others numeric;
  next_status text;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payment' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^PAY-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO current_row
  FROM app.payments AS p
  WHERE p.tenant_id = p_tenant_id AND p.payment_number = target_number
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  next_status := CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE current_row.status END;

  IF current_row.tax_invoice_id IS NOT NULL THEN
    -- Serialise on the invoice so two payments cannot both pass the check.
    SELECT * INTO linked_invoice
    FROM app.tax_invoices AS ti
    WHERE ti.tenant_id = p_tenant_id AND ti.id = current_row.tax_invoice_id
    FOR UPDATE;
    IF next_status = 'Received' THEN
      SELECT coalesce(sum(p.amount), 0) INTO paid_others
      FROM app.payments AS p
      WHERE p.tenant_id = p_tenant_id
        AND p.tax_invoice_id = current_row.tax_invoice_id
        AND p.status = 'Received'
        AND p.id <> current_row.id;
      IF paid_others + current_row.amount > linked_invoice.total THEN
        RAISE EXCEPTION 'exceeds_outstanding' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  UPDATE app.payments AS p
  SET status = next_status, updated_at = now()
  WHERE p.id = current_row.id
  RETURNING p.* INTO updated;

  SELECT l.lead_code INTO linked_lead_code
  FROM app.leads AS l
  WHERE l.tenant_id = updated.tenant_id AND l.id = updated.lead_id;
  RETURN app.payment_json(to_jsonb(updated), linked_lead_code, linked_invoice.invoice_code);
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_tax_invoice_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_tax_invoices_query(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_invoice_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_invoice_cancel(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_invoices_query(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_payments_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.tax_invoices FROM anon';
    EXECUTE 'REVOKE ALL ON app.e_invoices FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_tax_invoice_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_tax_invoices_query(uuid, jsonb, integer, integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_e_invoice_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_e_invoice_cancel(uuid, text, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_e_invoices_query(uuid, jsonb, integer, integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payments_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.tax_invoices FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.e_invoices FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_tax_invoice_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_tax_invoices_query(uuid, jsonb, integer, integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_e_invoice_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_e_invoice_cancel(uuid, text, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_e_invoices_query(uuid, jsonb, integer, integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payments_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_tax_invoice_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_tax_invoices_query(uuid, jsonb, integer, integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_e_invoice_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_e_invoice_cancel(uuid, text, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_e_invoices_query(uuid, jsonb, integer, integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_payments_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
