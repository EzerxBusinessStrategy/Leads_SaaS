-- Tenant e-way bill registrations linked to issued tax invoices.
-- Scope: app.e_waybills, the app.e_waybill_json helper, a guard trigger, and service-role-only
-- public.tenant_e_waybill* RPCs used by the NestJS API after it resolves the tenant from a verified
-- administrator session.
-- Design notes:
--   * No government (NIC) e-way bill gateway is connected. A registration records an e-way bill that the
--     company generated on the GST portal: its 12-digit number, dates and transport details, linked to one
--     issued tax invoice and that invoice's lead. The platform does not generate, validate or cancel the
--     bill on the portal.
--   * Each registration receives a per-tenant number (EW-000001) under an advisory lock. The tax invoice,
--     lead, customer, total and currency are resolved here from the database and snapshotted; clients only
--     name the tax invoice.
--   * One active registration per tax invoice, and an e-way bill number can be registered only once per
--     tenant. A registration can be cancelled with a reason (kept for audit); rows are never deleted.
--   * While Active, only the Part B style transport fields can change (mode, vehicle, transporter,
--     transporter ID, valid until, notes). Everything else is immutable. A Cancelled row is immutable.
--   * Validity is derived: an Active bill whose valid-until date has passed reads as Expired.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 with explicit authorization, after a
-- rolled-back dry run (67 smoke checks passed).

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS app.e_waybills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  e_waybill_number bigint NOT NULL,
  e_waybill_code text GENERATED ALWAYS AS ('EW-' || lpad(e_waybill_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  invoice_code text NOT NULL,
  customer_name text NOT NULL,
  total numeric(14, 2) NOT NULL,
  currency text NOT NULL,
  ewb_number text NOT NULL,
  ewb_date date NOT NULL,
  valid_until date,
  transport_mode text NOT NULL DEFAULT 'Road',
  vehicle_number text,
  transporter_name text NOT NULL DEFAULT '',
  transporter_id text,
  distance_km integer,
  from_place text NOT NULL DEFAULT '',
  from_pincode text,
  to_place text NOT NULL DEFAULT '',
  to_pincode text,
  status text NOT NULL DEFAULT 'Active',
  notes text NOT NULL DEFAULT '',
  cancelled_at timestamptz,
  cancel_reason text,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT e_waybills_tenant_number_unique UNIQUE (tenant_id, e_waybill_number),
  CONSTRAINT e_waybills_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT e_waybills_ewb_number_unique UNIQUE (tenant_id, ewb_number),
  CONSTRAINT e_waybills_tax_invoice_fk FOREIGN KEY (tenant_id, tax_invoice_id)
    REFERENCES app.tax_invoices (tenant_id, id),
  CONSTRAINT e_waybills_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT e_waybills_number_check CHECK (e_waybill_number > 0),
  CONSTRAINT e_waybills_total_check CHECK (total > 0),
  CONSTRAINT e_waybills_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT e_waybills_ewb_number_check CHECK (ewb_number ~ '^[0-9]{12}$'),
  CONSTRAINT e_waybills_valid_until_check CHECK (valid_until IS NULL OR valid_until >= ewb_date),
  CONSTRAINT e_waybills_mode_check CHECK (transport_mode IN ('Road', 'Rail', 'Air', 'Ship')),
  CONSTRAINT e_waybills_vehicle_check CHECK (vehicle_number IS NULL OR vehicle_number ~ '^[A-Z0-9]{4,20}$'),
  CONSTRAINT e_waybills_transporter_name_check CHECK (char_length(transporter_name) <= 160),
  CONSTRAINT e_waybills_transporter_id_check CHECK (transporter_id IS NULL OR transporter_id ~ '^[0-9A-Z]{15}$'),
  CONSTRAINT e_waybills_distance_check CHECK (distance_km IS NULL OR distance_km BETWEEN 1 AND 4000),
  CONSTRAINT e_waybills_from_place_check CHECK (char_length(from_place) <= 160),
  CONSTRAINT e_waybills_to_place_check CHECK (char_length(to_place) <= 160),
  CONSTRAINT e_waybills_from_pincode_check CHECK (from_pincode IS NULL OR from_pincode ~ '^[1-9][0-9]{5}$'),
  CONSTRAINT e_waybills_to_pincode_check CHECK (to_pincode IS NULL OR to_pincode ~ '^[1-9][0-9]{5}$'),
  CONSTRAINT e_waybills_status_check CHECK (status IN ('Active', 'Cancelled')),
  CONSTRAINT e_waybills_notes_check CHECK (char_length(notes) <= 2000),
  CONSTRAINT e_waybills_cancel_check CHECK (
    (status = 'Cancelled' AND cancelled_at IS NOT NULL AND char_length(btrim(coalesce(cancel_reason, ''))) BETWEEN 1 AND 300)
    OR (status = 'Active' AND cancelled_at IS NULL AND cancel_reason IS NULL)
  ),
  CONSTRAINT e_waybills_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT e_waybills_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS e_waybills_one_active_per_invoice
  ON app.e_waybills (tenant_id, tax_invoice_id) WHERE status = 'Active';
CREATE INDEX IF NOT EXISTS e_waybills_tenant_created_idx
  ON app.e_waybills (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS e_waybills_tenant_lead_idx
  ON app.e_waybills (tenant_id, lead_id);
CREATE INDEX IF NOT EXISTS e_waybills_code_trgm_idx
  ON app.e_waybills USING gin (e_waybill_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS e_waybills_ewb_number_trgm_idx
  ON app.e_waybills USING gin (ewb_number extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS e_waybills_invoice_code_trgm_idx
  ON app.e_waybills USING gin (invoice_code extensions.gin_trgm_ops);

ALTER TABLE app.e_waybills ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.e_waybills FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS e_waybills_tenant_isolation ON app.e_waybills;
CREATE POLICY e_waybills_tenant_isolation ON app.e_waybills
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.e_waybills FROM PUBLIC;

-- Rows are never deleted. A Cancelled row never changes. While Active, only the transport fields, notes,
-- the cancellation columns and updated_at may change.
CREATE OR REPLACE FUNCTION app.guard_e_waybills()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  changeable text[] := ARRAY[
    'status', 'cancelled_at', 'cancel_reason', 'updated_at', 'e_waybill_code', 'transport_mode',
    'vehicle_number', 'transporter_name', 'transporter_id', 'valid_until', 'notes'
  ];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'e-way bills cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'Cancelled' THEN
    RAISE EXCEPTION 'a cancelled e-way bill cannot be changed' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - changeable) IS DISTINCT FROM (to_jsonb(OLD) - changeable) THEN
    RAISE EXCEPTION 'e-way bill registrations are immutable except for transport details and cancellation'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS e_waybills_guard ON app.e_waybills;
CREATE TRIGGER e_waybills_guard
  BEFORE UPDATE OR DELETE ON app.e_waybills
  FOR EACH ROW EXECUTE FUNCTION app.guard_e_waybills();

REVOKE ALL ON FUNCTION app.guard_e_waybills() FROM PUBLIC;

-- row_json keys: every app.e_waybills column, plus lead_code, lead_first, lead_last, lead_org, lead_email and
-- invoice_date. today is the caller's local date, used to derive "expired".
CREATE OR REPLACE FUNCTION app.e_waybill_json(row_json jsonb, today date)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'e_waybill_code',
    'status', row_json ->> 'status',
    'expired', (
      row_json ->> 'status' = 'Active'
      AND nullif(row_json ->> 'valid_until', '') IS NOT NULL
      AND (row_json ->> 'valid_until')::date < today
    ),
    'ewbNumber', row_json ->> 'ewb_number',
    'ewbDate', row_json ->> 'ewb_date',
    'validUntil', row_json ->> 'valid_until',
    'transportMode', row_json ->> 'transport_mode',
    'vehicleNumber', row_json ->> 'vehicle_number',
    'transporterName', row_json ->> 'transporter_name',
    'transporterId', row_json ->> 'transporter_id',
    'distanceKm', (row_json ->> 'distance_km')::integer,
    'fromPlace', row_json ->> 'from_place',
    'fromPincode', row_json ->> 'from_pincode',
    'toPlace', row_json ->> 'to_place',
    'toPincode', row_json ->> 'to_pincode',
    'notes', row_json ->> 'notes',
    'cancelledAt', row_json ->> 'cancelled_at',
    'cancelReason', row_json ->> 'cancel_reason',
    'customerName', row_json ->> 'customer_name',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at',
    'taxInvoice', jsonb_build_object(
      'code', row_json ->> 'invoice_code',
      'date', row_json ->> 'invoice_date',
      'total', row_json ->> 'total',
      'currency', row_json ->> 'currency'
    ),
    'lead', jsonb_build_object(
      'code', row_json ->> 'lead_code',
      'name', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
      'organization', coalesce(row_json ->> 'lead_org', ''),
      'email', coalesce(row_json ->> 'lead_email', '')
    )
  );
$$;

REVOKE ALL ON FUNCTION app.e_waybill_json(jsonb, date) FROM PUBLIC;

-- Registers an e-way bill against an issued tax invoice. Returns NULL when the tax invoice is unknown.
-- Payload: taxInvoiceCode, ewbNumber, ewbDate, validUntil, transportMode, vehicleNumber, transporterName,
-- transporterId, distanceKm, fromPlace, fromPincode, toPlace, toPincode, notes.
CREATE OR REPLACE FUNCTION public.tenant_e_waybill_create(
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
  created app.e_waybills%ROWTYPE;
  new_ewb_date date;
  new_valid_until date;
BEGIN
  IF p_tenant_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_e_waybill' USING ERRCODE = '22023';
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
    SELECT 1 FROM app.e_waybills AS e
    WHERE e.tenant_id = p_tenant_id AND e.tax_invoice_id = invoice.id AND e.status = 'Active'
  ) THEN
    RAISE EXCEPTION 'e_waybill_exists' USING ERRCODE = '23505';
  END IF;
  IF EXISTS (
    SELECT 1 FROM app.e_waybills AS e
    WHERE e.tenant_id = p_tenant_id AND e.ewb_number = p_payload ->> 'ewbNumber'
  ) THEN
    RAISE EXCEPTION 'ewb_number_exists' USING ERRCODE = '23505';
  END IF;

  new_ewb_date := (p_payload ->> 'ewbDate')::date;
  new_valid_until := nullif(p_payload ->> 'validUntil', '')::date;
  IF new_valid_until IS NOT NULL AND new_valid_until < new_ewb_date THEN
    RAISE EXCEPTION 'invalid_valid_until' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = invoice.lead_id;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.e_waybills:' || p_tenant_id::text, 0));
  SELECT coalesce(max(e_waybill_number), 0) + 1 INTO next_number
  FROM app.e_waybills WHERE tenant_id = p_tenant_id;

  INSERT INTO app.e_waybills (
    tenant_id, e_waybill_number, tax_invoice_id, lead_id, invoice_code, customer_name, total, currency,
    ewb_number, ewb_date, valid_until, transport_mode, vehicle_number, transporter_name, transporter_id,
    distance_km, from_place, from_pincode, to_place, to_pincode, notes, owner_ref, owner_name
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
    p_payload ->> 'ewbNumber',
    new_ewb_date,
    new_valid_until,
    coalesce(nullif(p_payload ->> 'transportMode', ''), 'Road'),
    nullif(p_payload ->> 'vehicleNumber', ''),
    coalesce(p_payload ->> 'transporterName', ''),
    nullif(p_payload ->> 'transporterId', ''),
    nullif(p_payload ->> 'distanceKm', '')::integer,
    coalesce(p_payload ->> 'fromPlace', ''),
    nullif(p_payload ->> 'fromPincode', ''),
    coalesce(p_payload ->> 'toPlace', ''),
    nullif(p_payload ->> 'toPincode', ''),
    coalesce(p_payload ->> 'notes', ''),
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.e_waybill_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'invoice_date', invoice.invoice_date
    ),
    (now() AT TIME ZONE 'UTC')::date
  );
END;
$$;

-- Updates the transport details of an Active e-way bill (the vehicle or transporter can change after the bill
-- is generated). Replaces transportMode, vehicleNumber, transporterName, transporterId, validUntil and notes.
-- Returns NULL when the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_e_waybill_update(
  p_tenant_id uuid,
  p_code text,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target app.e_waybills%ROWTYPE;
  invoice app.tax_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  new_valid_until date;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_e_waybill' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO target
  FROM app.e_waybills AS e
  WHERE e.tenant_id = p_tenant_id AND e.e_waybill_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF target.status <> 'Active' THEN
    RAISE EXCEPTION 'e_waybill_not_active' USING ERRCODE = '23514';
  END IF;

  new_valid_until := nullif(p_payload ->> 'validUntil', '')::date;
  IF new_valid_until IS NOT NULL AND new_valid_until < target.ewb_date THEN
    RAISE EXCEPTION 'invalid_valid_until' USING ERRCODE = '23514';
  END IF;

  UPDATE app.e_waybills AS e
  SET transport_mode = coalesce(nullif(p_payload ->> 'transportMode', ''), 'Road'),
      vehicle_number = nullif(p_payload ->> 'vehicleNumber', ''),
      transporter_name = coalesce(p_payload ->> 'transporterName', ''),
      transporter_id = nullif(p_payload ->> 'transporterId', ''),
      valid_until = new_valid_until,
      notes = coalesce(p_payload ->> 'notes', ''),
      updated_at = now()
  WHERE e.id = target.id
  RETURNING e.* INTO target;

  SELECT * INTO invoice FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.id = target.tax_invoice_id;
  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = target.lead_id;

  RETURN app.e_waybill_json(
    to_jsonb(target) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'invoice_date', invoice.invoice_date
    ),
    (now() AT TIME ZONE 'UTC')::date
  );
END;
$$;

-- Cancels an Active e-way bill with a reason. Returns NULL when the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_e_waybill_cancel(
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
  target app.e_waybills%ROWTYPE;
  invoice app.tax_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'invalid_e_waybill' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO target
  FROM app.e_waybills AS e
  WHERE e.tenant_id = p_tenant_id AND e.e_waybill_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF target.status <> 'Active' THEN
    RAISE EXCEPTION 'e_waybill_not_active' USING ERRCODE = '23514';
  END IF;

  UPDATE app.e_waybills AS e
  SET status = 'Cancelled', cancelled_at = now(), cancel_reason = btrim(p_reason), updated_at = now()
  WHERE e.id = target.id
  RETURNING e.* INTO target;

  SELECT * INTO invoice FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.id = target.tax_invoice_id;
  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = target.lead_id;

  RETURN app.e_waybill_json(
    to_jsonb(target) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'invoice_date', invoice.invoice_date
    ),
    (now() AT TIME ZONE 'UTC')::date
  );
END;
$$;

-- Server-side search, filters, summary and paging.
-- Filters: search (e-way bill code, e-way bill number, tax invoice, lead ID, customer, lead contact, vehicle,
-- transporter), status (Active = active and not expired | Expired | Cancelled), mode, owner, leadCode,
-- from, to (e-way bill date), timezone.
CREATE OR REPLACE FUNCTION public.tenant_e_waybills_query(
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
  f_mode text := nullif(filters ->> 'mode', '');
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
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      l.email AS lead_email,
      (e.status = 'Active' AND e.valid_until IS NOT NULL AND e.valid_until < today) AS is_expired
    FROM app.e_waybills AS e
    JOIN app.tax_invoices AS ti ON ti.tenant_id = e.tenant_id AND ti.id = e.tax_invoice_id
    JOIN app.leads AS l ON l.tenant_id = e.tenant_id AND l.id = e.lead_id
    WHERE e.tenant_id = p_tenant_id
  ),
  options AS (
    SELECT owner_ref, max(owner_name) AS owner_name FROM base GROUP BY owner_ref
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_status IS NULL
        OR (f_status = 'Active' AND b.status = 'Active' AND NOT b.is_expired)
        OR (f_status = 'Expired' AND b.is_expired)
        OR (f_status = 'Cancelled' AND b.status = 'Cancelled'))
      AND (f_mode IS NULL OR b.transport_mode = f_mode)
      AND (f_owner IS NULL OR b.owner_ref = f_owner)
      AND (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_from IS NULL OR b.ewb_date >= f_from)
      AND (f_to IS NULL OR b.ewb_date <= f_to)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.e_waybill_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.ewb_number ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_org ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_email ILIKE '%' || app.escape_like(t.term) || '%'
          OR (b.lead_first || ' ' || b.lead_last) ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(b.vehicle_number, '') ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.transporter_name ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'summary', jsonb_build_object(
      'activeCount', (SELECT count(*) FROM filtered WHERE status = 'Active' AND NOT is_expired),
      'expiredCount', (SELECT count(*) FROM filtered WHERE is_expired),
      'missingVehicleCount', (
        SELECT count(*) FROM filtered
        WHERE status = 'Active' AND NOT is_expired AND transport_mode = 'Road' AND vehicle_number IS NULL
      ),
      'cancelledCount', (SELECT count(*) FROM filtered WHERE status = 'Cancelled')
    ),
    'filterOptions', jsonb_build_object(
      'owners', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('ref', o.owner_ref, 'name', o.owner_name) ORDER BY o.owner_name), '[]'::jsonb)
        FROM options AS o
      )
    ),
    'items', (
      SELECT coalesce(
        jsonb_agg(app.e_waybill_json(to_jsonb(pg), today) ORDER BY pg.created_at DESC, pg.e_waybill_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, e_waybill_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Issued tax invoices that do not yet have an active e-way bill, for the registration form.
-- Filters: search (invoice number, lead ID, customer, lead contact), leadCode.
CREATE OR REPLACE FUNCTION public.tenant_e_waybill_eligible_invoices(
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
  row_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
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

  WITH filtered AS (
    SELECT
      ti.invoice_code,
      ti.customer_name,
      ti.invoice_date,
      ti.total,
      ti.currency,
      ti.created_at,
      ti.invoice_number,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      l.email AS lead_email
    FROM app.tax_invoices AS ti
    JOIN app.leads AS l ON l.tenant_id = ti.tenant_id AND l.id = ti.lead_id
    WHERE ti.tenant_id = p_tenant_id
      AND ti.status = 'Issued'
      AND NOT EXISTS (
        SELECT 1 FROM app.e_waybills AS e
        WHERE e.tenant_id = ti.tenant_id AND e.tax_invoice_id = ti.id AND e.status = 'Active'
      )
      AND (f_lead IS NULL OR l.lead_code = f_lead)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          ti.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR ti.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.organization ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.email ILIKE '%' || app.escape_like(t.term) || '%'
          OR (l.first_name || ' ' || l.last_name) ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'code', pg.invoice_code,
            'leadCode', pg.lead_code,
            'leadName', btrim(pg.lead_first || ' ' || pg.lead_last),
            'leadOrganization', pg.lead_org,
            'leadEmail', pg.lead_email,
            'customerName', pg.customer_name,
            'invoiceDate', pg.invoice_date,
            'total', pg.total::text,
            'currency', pg.currency
          )
          ORDER BY pg.created_at DESC, pg.invoice_number DESC
        ),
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

REVOKE ALL ON FUNCTION public.tenant_e_waybill_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_waybill_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_waybill_cancel(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_waybills_query(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_e_waybill_eligible_invoices(uuid, jsonb, integer, integer) FROM PUBLIC;

DO $$
DECLARE
  signature text;
  signatures text[] := ARRAY[
    'public.tenant_e_waybill_create(uuid, text, text, jsonb)',
    'public.tenant_e_waybill_update(uuid, text, jsonb)',
    'public.tenant_e_waybill_cancel(uuid, text, text)',
    'public.tenant_e_waybills_query(uuid, jsonb, integer, integer)',
    'public.tenant_e_waybill_eligible_invoices(uuid, jsonb, integer, integer)'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.e_waybills FROM anon';
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.e_waybills FROM authenticated';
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