-- Tenant delivery challans linked to issued tax invoices.
-- Scope: app.delivery_challans, JSON/reading helpers, a guard trigger, and service-role-only
-- public.tenant_delivery_challan* RPCs used by the NestJS API after it resolves the tenant from a verified
-- administrator session.
-- Design notes:
--   * A challan is a dispatch document for goods already invoiced. It links to one Issued tax invoice (and
--     through it the lead). Clients name only the invoice; the lead, customer and invoice snapshot are resolved
--     here from the database.
--   * Each challan receives a per-tenant number (DC-000001) under an advisory lock. Numbers are assigned by
--     the database, never typed by the client.
--   * The challan form is pre-filled from the invoice: tenant_delivery_challan_prefill reads the invoice's
--     stored detail sections (addresses, contact, order and delivery references, company information,
--     signatory) and its "Item N: ..." lines, and reports how much of each line has already been dispatched.
--   * Partial dispatch is supported. A challan item may reference an invoice line; the quantity dispatched
--     across all non-cancelled challans for that line can never exceed the invoiced quantity (checked under a
--     row lock on the invoice). Items with no invoice line are free-form. Quantities that cannot be read from
--     the invoice are not limited.
--   * A challan is immutable once saved. It can only be cancelled with a reason, which frees its quantities
--     for a new challan. Rows are never deleted.
--   * Status is Created or Cancelled. "Created" records that the document was prepared; it is not proof of
--     shipment or delivery.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 with explicit authorization, after a
--   rolled-back dry run (85 checks) covering prefill, numbering, partial dispatch, cancellation, immutability,
--   filters, grants, RLS and cross-tenant isolation.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Items must be a JSON array of 1 to 100 objects, each with a name and a positive quantity (up to 3 decimals).
CREATE OR REPLACE FUNCTION app.valid_challan_items(items jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_typeof(items) = 'array'
    AND jsonb_array_length(items) BETWEEN 1 AND 100
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(items) AS it
      WHERE jsonb_typeof(it) <> 'object'
        OR btrim(coalesce(it ->> 'name', '')) = ''
        OR CASE
          WHEN coalesce(it ->> 'quantity', '') ~ '^[0-9]{1,9}(\.[0-9]{1,3})?$' THEN (it ->> 'quantity')::numeric <= 0
          ELSE true
        END
    );
$$;

REVOKE ALL ON FUNCTION app.valid_challan_items(jsonb) FROM PUBLIC;

CREATE TABLE IF NOT EXISTS app.delivery_challans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  challan_number bigint NOT NULL,
  challan_code text GENERATED ALWAYS AS ('DC-' || lpad(challan_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  invoice_code text NOT NULL,
  customer_name text NOT NULL,
  challan_date date NOT NULL,
  billing_address text NOT NULL DEFAULT '',
  shipping_address text NOT NULL DEFAULT '',
  contact_person text NOT NULL DEFAULT '',
  contact_mobile text NOT NULL DEFAULT '',
  dispatched_through text NOT NULL DEFAULT '',
  destination text NOT NULL DEFAULT '',
  tracking_number text NOT NULL DEFAULT '',
  sender_name text NOT NULL DEFAULT '',
  sender_business_type text NOT NULL DEFAULT '',
  sender_address text NOT NULL DEFAULT '',
  sender_phone text NOT NULL DEFAULT '',
  items jsonb NOT NULL,
  signatory_name text NOT NULL DEFAULT '',
  signatory_title text NOT NULL DEFAULT '',
  signature_stamp text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Created',
  cancelled_at timestamptz,
  cancel_reason text,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT delivery_challans_tenant_number_unique UNIQUE (tenant_id, challan_number),
  CONSTRAINT delivery_challans_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT delivery_challans_tax_invoice_fk FOREIGN KEY (tenant_id, tax_invoice_id)
    REFERENCES app.tax_invoices (tenant_id, id),
  CONSTRAINT delivery_challans_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT delivery_challans_number_check CHECK (challan_number > 0),
  CONSTRAINT delivery_challans_items_check CHECK (app.valid_challan_items(items)),
  CONSTRAINT delivery_challans_text_check CHECK (
    char_length(billing_address) <= 500 AND char_length(shipping_address) <= 500
    AND char_length(contact_person) <= 160 AND char_length(contact_mobile) <= 40
    AND char_length(dispatched_through) <= 160 AND char_length(destination) <= 160
    AND char_length(tracking_number) <= 80 AND char_length(sender_name) <= 160
    AND char_length(sender_business_type) <= 120 AND char_length(sender_address) <= 500
    AND char_length(sender_phone) <= 40 AND char_length(signatory_name) <= 120
    AND char_length(signatory_title) <= 120 AND char_length(signature_stamp) <= 80
    AND char_length(notes) <= 2000
  ),
  CONSTRAINT delivery_challans_status_check CHECK (status IN ('Created', 'Cancelled')),
  CONSTRAINT delivery_challans_cancel_check CHECK (
    (status = 'Cancelled' AND cancelled_at IS NOT NULL AND char_length(btrim(coalesce(cancel_reason, ''))) BETWEEN 1 AND 300)
    OR (status = 'Created' AND cancelled_at IS NULL AND cancel_reason IS NULL)
  ),
  CONSTRAINT delivery_challans_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT delivery_challans_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS delivery_challans_tenant_created_idx
  ON app.delivery_challans (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS delivery_challans_tenant_invoice_idx
  ON app.delivery_challans (tenant_id, tax_invoice_id);
CREATE INDEX IF NOT EXISTS delivery_challans_tenant_lead_idx
  ON app.delivery_challans (tenant_id, lead_id);
CREATE INDEX IF NOT EXISTS delivery_challans_code_trgm_idx
  ON app.delivery_challans USING gin (challan_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS delivery_challans_invoice_code_trgm_idx
  ON app.delivery_challans USING gin (invoice_code extensions.gin_trgm_ops);

ALTER TABLE app.delivery_challans ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.delivery_challans FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS delivery_challans_tenant_isolation ON app.delivery_challans;
CREATE POLICY delivery_challans_tenant_isolation ON app.delivery_challans
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.delivery_challans FROM PUBLIC;

-- Rows are never deleted. A Cancelled row never changes. A Created row can only be cancelled.
CREATE OR REPLACE FUNCTION app.guard_delivery_challans()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  changeable text[] := ARRAY['status', 'cancelled_at', 'cancel_reason', 'updated_at', 'challan_code'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'delivery challans cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'Cancelled' THEN
    RAISE EXCEPTION 'a cancelled delivery challan cannot be changed' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - changeable) IS DISTINCT FROM (to_jsonb(OLD) - changeable) THEN
    RAISE EXCEPTION 'delivery challans are immutable except for cancellation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS delivery_challans_guard ON app.delivery_challans;
CREATE TRIGGER delivery_challans_guard
  BEFORE UPDATE OR DELETE ON app.delivery_challans
  FOR EACH ROW EXECUTE FUNCTION app.guard_delivery_challans();

REVOKE ALL ON FUNCTION app.guard_delivery_challans() FROM PUBLIC;

-- First non-empty value of an invoice detail field whose label matches the LIKE pattern, in any section.
CREATE OR REPLACE FUNCTION app.invoice_detail_value(p_details jsonb, p_label_like text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(btrim(f ->> 'value'), '')
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_details) = 'array' THEN p_details ELSE '[]'::jsonb END) AS s,
       jsonb_array_elements(CASE WHEN jsonb_typeof(s -> 'fields') = 'array' THEN s -> 'fields' ELSE '[]'::jsonb END) AS f
  WHERE f ->> 'label' LIKE p_label_like AND nullif(btrim(f ->> 'value'), '') IS NOT NULL
  LIMIT 1;
$$;

-- The goods on an invoice: [{line, name, description, hsnCode, unit, quantity, quantityText}] built from the
-- "Item N: ..." fields of its Items section. quantity is the leading number of the quantity text (null when it
-- cannot be read). Rows with neither a name nor a quantity are skipped.
CREATE OR REPLACE FUNCTION app.invoice_challan_lines(p_details jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  WITH fields AS (
    SELECT (x.parts)[1]::integer AS line_no, lower(btrim((x.parts)[2])) AS label, btrim(f ->> 'value') AS value
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_details) = 'array' THEN p_details ELSE '[]'::jsonb END) AS s,
         jsonb_array_elements(CASE WHEN jsonb_typeof(s -> 'fields') = 'array' THEN s -> 'fields' ELSE '[]'::jsonb END) AS f,
         LATERAL (SELECT regexp_match(f ->> 'label', '^Item ([0-9]{1,3}): (.+)$') AS parts) AS x
    WHERE s ->> 'section' = 'Items' AND x.parts IS NOT NULL
  ),
  lines AS (
    SELECT
      line_no,
      max(value) FILTER (WHERE label = 'item name') AS name,
      max(value) FILTER (WHERE label = 'description') AS description,
      max(value) FILTER (WHERE label = 'hsn code') AS hsn_code,
      max(value) FILTER (WHERE label = 'quantity') AS quantity_text,
      max(value) FILTER (WHERE label = 'unit') AS unit
    FROM fields
    GROUP BY line_no
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'line', line_no,
        'name', coalesce(name, ''),
        'description', coalesce(description, ''),
        'hsnCode', coalesce(hsn_code, ''),
        'unit', coalesce(unit, ''),
        'quantity', (regexp_match(coalesce(quantity_text, ''), '^\s*([0-9]{1,9}(\.[0-9]{1,3})?)(?![0-9,.])'))[1],
        'quantityText', coalesce(quantity_text, '')
      )
      ORDER BY line_no
    ),
    '[]'::jsonb
  )
  FROM lines
  WHERE coalesce(name, '') <> '' OR coalesce(quantity_text, '') <> '';
$$;

-- Quantity already dispatched per invoice line across non-cancelled challans.
CREATE OR REPLACE FUNCTION app.challan_dispatched_lines(p_tenant_id uuid, p_invoice_id uuid)
RETURNS TABLE (line_no integer, qty numeric)
LANGUAGE sql
STABLE
AS $$
  SELECT (it ->> 'invoiceLine')::integer, sum((it ->> 'quantity')::numeric)
  FROM app.delivery_challans AS c, jsonb_array_elements(c.items) AS it
  WHERE c.tenant_id = p_tenant_id AND c.tax_invoice_id = p_invoice_id AND c.status = 'Created'
    AND coalesce(it ->> 'invoiceLine', '') ~ '^[0-9]{1,3}$'
  GROUP BY 1;
$$;

REVOKE ALL ON FUNCTION app.invoice_detail_value(jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.invoice_challan_lines(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.challan_dispatched_lines(uuid, uuid) FROM PUBLIC;

-- row_json keys: every app.delivery_challans column, plus invoice_date, invoice_total, invoice_currency,
-- lead_code, lead_first, lead_last, lead_org, lead_email and lead_phone.
CREATE OR REPLACE FUNCTION app.delivery_challan_json(row_json jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'challan_code',
    'status', row_json ->> 'status',
    'challanDate', row_json ->> 'challan_date',
    'customerName', row_json ->> 'customer_name',
    'billingAddress', row_json ->> 'billing_address',
    'shippingAddress', row_json ->> 'shipping_address',
    'contactPerson', row_json ->> 'contact_person',
    'contactMobile', row_json ->> 'contact_mobile',
    'dispatchedThrough', row_json ->> 'dispatched_through',
    'destination', row_json ->> 'destination',
    'trackingNumber', row_json ->> 'tracking_number',
    'sender', jsonb_build_object(
      'name', row_json ->> 'sender_name',
      'businessType', row_json ->> 'sender_business_type',
      'address', row_json ->> 'sender_address',
      'phone', row_json ->> 'sender_phone'
    ),
    'items', row_json -> 'items',
    'signatory', jsonb_build_object(
      'name', row_json ->> 'signatory_name',
      'title', row_json ->> 'signatory_title',
      'stamp', row_json ->> 'signature_stamp'
    ),
    'notes', row_json ->> 'notes',
    'cancelledAt', row_json ->> 'cancelled_at',
    'cancelReason', row_json ->> 'cancel_reason',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at',
    'taxInvoice', jsonb_build_object(
      'code', row_json ->> 'invoice_code',
      'date', row_json ->> 'invoice_date',
      'total', row_json ->> 'invoice_total',
      'currency', row_json ->> 'invoice_currency'
    ),
    'lead', jsonb_build_object(
      'code', row_json ->> 'lead_code',
      'name', btrim(coalesce(row_json ->> 'lead_first', '') || ' ' || coalesce(row_json ->> 'lead_last', '')),
      'organization', coalesce(row_json ->> 'lead_org', ''),
      'email', coalesce(row_json ->> 'lead_email', ''),
      'phone', coalesce(row_json ->> 'lead_phone', '')
    )
  );
$$;

REVOKE ALL ON FUNCTION app.delivery_challan_json(jsonb) FROM PUBLIC;

-- Everything the challan form needs once an invoice is chosen. Returns NULL when the invoice is unknown.
-- details: addresses, contact, order and delivery references, device serial, warranty, company information and
-- signatory read from the invoice. lines: the invoiced goods with dispatched and remaining quantities.
-- challans: the invoice's existing challans.
CREATE OR REPLACE FUNCTION public.tenant_delivery_challan_prefill(
  p_tenant_id uuid,
  p_invoice_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  invoice app.tax_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  lines jsonb;
BEGIN
  IF p_tenant_id IS NULL OR p_invoice_code IS NULL THEN
    RAISE EXCEPTION 'invalid_challan' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO invoice
  FROM app.tax_invoices AS ti
  WHERE ti.tenant_id = p_tenant_id AND ti.invoice_code = p_invoice_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = invoice.lead_id;

  SELECT coalesce(
    jsonb_agg(
      l.item || jsonb_build_object(
        'dispatched', trim_scale(coalesce(d.qty, 0))::text,
        'remaining', CASE WHEN l.item ->> 'quantity' IS NULL THEN NULL
          ELSE trim_scale(greatest((l.item ->> 'quantity')::numeric - coalesce(d.qty, 0), 0))::text END
      )
      ORDER BY (l.item ->> 'line')::integer
    ),
    '[]'::jsonb
  )
  INTO lines
  FROM (
    SELECT value AS item FROM jsonb_array_elements(app.invoice_challan_lines(invoice.details))
  ) AS l
  LEFT JOIN app.challan_dispatched_lines(p_tenant_id, invoice.id) AS d ON d.line_no = (l.item ->> 'line')::integer;

  RETURN jsonb_build_object(
    'invoice', jsonb_build_object(
      'code', invoice.invoice_code,
      'date', invoice.invoice_date,
      'dueDate', invoice.due_date,
      'status', invoice.status,
      'customerName', invoice.customer_name,
      'total', invoice.total::text,
      'currency', invoice.currency
    ),
    'lead', jsonb_build_object(
      'code', lead_row.lead_code,
      'name', btrim(lead_row.first_name || ' ' || lead_row.last_name),
      'organization', lead_row.organization,
      'email', lead_row.email,
      'phone', lead_row.phone,
      'address', lead_row.address
    ),
    'details', jsonb_build_object(
      'billingAddress', coalesce(app.invoice_detail_value(invoice.details, 'Billing address'), nullif(btrim(lead_row.address), ''), ''),
      'shippingAddress', coalesce(app.invoice_detail_value(invoice.details, 'Shipping address'), ''),
      'contactPerson', coalesce(app.invoice_detail_value(invoice.details, 'Contact person'), nullif(btrim(lead_row.first_name || ' ' || lead_row.last_name), ''), ''),
      'contactMobile', coalesce(app.invoice_detail_value(invoice.details, 'Contact mobile'), nullif(btrim(lead_row.phone), ''), ''),
      'orderNumber', coalesce(app.invoice_detail_value(invoice.details, 'Buyer_s order number'), ''),
      'orderDate', coalesce(app.invoice_detail_value(invoice.details, 'Buyer_s order date'), ''),
      'dispatchedThrough', coalesce(app.invoice_detail_value(invoice.details, 'Dispatched through'), ''),
      'destination', coalesce(app.invoice_detail_value(invoice.details, 'Destination'), ''),
      'trackingNumber', coalesce(app.invoice_detail_value(invoice.details, 'Tracking number'), ''),
      'deviceSerial', coalesce(app.invoice_detail_value(invoice.details, 'Device serial number'), ''),
      'warrantyTill', coalesce(app.invoice_detail_value(invoice.details, 'Warranty till'), ''),
      'senderName', coalesce(app.invoice_detail_value(invoice.details, 'Company name'), ''),
      'senderAddress', coalesce(app.invoice_detail_value(invoice.details, 'Company address'), ''),
      'senderPhone', coalesce(app.invoice_detail_value(invoice.details, 'Phone'), ''),
      'signatoryName', coalesce(app.invoice_detail_value(invoice.details, 'Signatory name'), ''),
      'signatoryTitle', coalesce(app.invoice_detail_value(invoice.details, 'Signatory title'), '')
    ),
    'lines', lines,
    'challans', (
      SELECT coalesce(
        jsonb_agg(jsonb_build_object('code', c.challan_code, 'status', c.status, 'date', c.challan_date) ORDER BY c.challan_number),
        '[]'::jsonb
      )
      FROM app.delivery_challans AS c
      WHERE c.tenant_id = p_tenant_id AND c.tax_invoice_id = invoice.id
    )
  );
END;
$$;

-- Creates a challan against an Issued tax invoice. Returns NULL when the invoice is unknown.
-- Payload: taxInvoiceCode, challanDate, billingAddress, shippingAddress, contactPerson, contactMobile,
-- dispatchedThrough, destination, trackingNumber, senderName, senderBusinessType, senderAddress, senderPhone,
-- items [{invoiceLine, orderMemoNumber, date, quantity, unit, name, deviceNumber, manufacturingDate,
-- warrantyPeriod, hsnCode}], signatoryName, signatoryTitle, signatureStamp, notes.
CREATE OR REPLACE FUNCTION public.tenant_delivery_challan_create(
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
  created app.delivery_challans%ROWTYPE;
  requested record;
  invoice_qty numeric;
  already numeric;
  line_found boolean;
BEGIN
  IF p_tenant_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
     OR jsonb_typeof(p_payload -> 'items') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'invalid_challan' USING ERRCODE = '22023';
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
  IF NOT app.valid_challan_items(p_payload -> 'items') THEN
    RAISE EXCEPTION 'invalid_challan_items' USING ERRCODE = '22023';
  END IF;

  -- The invoice row is locked, so concurrent challans for it are checked one after another.
  FOR requested IN
    SELECT (it ->> 'invoiceLine')::integer AS line_no, sum((it ->> 'quantity')::numeric) AS qty
    FROM jsonb_array_elements(p_payload -> 'items') AS it
    WHERE coalesce(it ->> 'invoiceLine', '') ~ '^[0-9]{1,3}$'
    GROUP BY 1
  LOOP
    SELECT true, (l ->> 'quantity')::numeric INTO line_found, invoice_qty
    FROM jsonb_array_elements(app.invoice_challan_lines(invoice.details)) AS l
    WHERE (l ->> 'line')::integer = requested.line_no;
    IF line_found IS NOT TRUE THEN
      RAISE EXCEPTION 'invalid_invoice_line' USING ERRCODE = '23514';
    END IF;
    IF invoice_qty IS NOT NULL THEN
      SELECT coalesce(sum(d.qty), 0) INTO already
      FROM app.challan_dispatched_lines(p_tenant_id, invoice.id) AS d WHERE d.line_no = requested.line_no;
      IF requested.qty > invoice_qty - already THEN
        RAISE EXCEPTION 'exceeds_invoice_quantity' USING ERRCODE = '23514';
      END IF;
    END IF;
    line_found := NULL;
    invoice_qty := NULL;
  END LOOP;

  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = invoice.lead_id;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.delivery_challans:' || p_tenant_id::text, 0));
  SELECT coalesce(max(challan_number), 0) + 1 INTO next_number
  FROM app.delivery_challans WHERE tenant_id = p_tenant_id;

  INSERT INTO app.delivery_challans (
    tenant_id, challan_number, tax_invoice_id, lead_id, invoice_code, customer_name, challan_date,
    billing_address, shipping_address, contact_person, contact_mobile, dispatched_through, destination,
    tracking_number, sender_name, sender_business_type, sender_address, sender_phone, items,
    signatory_name, signatory_title, signature_stamp, notes, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    invoice.id,
    invoice.lead_id,
    invoice.invoice_code,
    invoice.customer_name,
    (p_payload ->> 'challanDate')::date,
    coalesce(p_payload ->> 'billingAddress', ''),
    coalesce(p_payload ->> 'shippingAddress', ''),
    coalesce(p_payload ->> 'contactPerson', ''),
    coalesce(p_payload ->> 'contactMobile', ''),
    coalesce(p_payload ->> 'dispatchedThrough', ''),
    coalesce(p_payload ->> 'destination', ''),
    coalesce(p_payload ->> 'trackingNumber', ''),
    coalesce(p_payload ->> 'senderName', ''),
    coalesce(p_payload ->> 'senderBusinessType', ''),
    coalesce(p_payload ->> 'senderAddress', ''),
    coalesce(p_payload ->> 'senderPhone', ''),
    p_payload -> 'items',
    coalesce(p_payload ->> 'signatoryName', ''),
    coalesce(p_payload ->> 'signatoryTitle', ''),
    coalesce(p_payload ->> 'signatureStamp', ''),
    coalesce(p_payload ->> 'notes', ''),
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.delivery_challan_json(
    to_jsonb(created) || jsonb_build_object(
      'invoice_date', invoice.invoice_date,
      'invoice_total', invoice.total::text,
      'invoice_currency', invoice.currency,
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'lead_phone', lead_row.phone
    )
  );
END;
$$;

-- Cancels a Created challan with a reason, freeing its quantities. Returns NULL when the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_delivery_challan_cancel(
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
  target app.delivery_challans%ROWTYPE;
  invoice app.tax_invoices%ROWTYPE;
  lead_row app.leads%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR char_length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'invalid_challan' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO target
  FROM app.delivery_challans AS c
  WHERE c.tenant_id = p_tenant_id AND c.challan_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF target.status <> 'Created' THEN
    RAISE EXCEPTION 'challan_not_active' USING ERRCODE = '23514';
  END IF;

  UPDATE app.delivery_challans AS c
  SET status = 'Cancelled', cancelled_at = now(), cancel_reason = btrim(p_reason), updated_at = now()
  WHERE c.id = target.id
  RETURNING c.* INTO target;

  SELECT * INTO invoice FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.id = target.tax_invoice_id;
  SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = target.lead_id;

  RETURN app.delivery_challan_json(
    to_jsonb(target) || jsonb_build_object(
      'invoice_date', invoice.invoice_date,
      'invoice_total', invoice.total::text,
      'invoice_currency', invoice.currency,
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'lead_org', lead_row.organization,
      'lead_email', lead_row.email,
      'lead_phone', lead_row.phone
    )
  );
END;
$$;

-- Server-side search, filters, summary and paging.
-- Filters: search (challan code, invoice, lead ID, customer, lead contact, item names and device numbers,
-- contact person, tracking number), status (Created | Cancelled), owner, leadCode, invoiceCode, from, to
-- (challan date).
CREATE OR REPLACE FUNCTION public.tenant_delivery_challans_query(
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
  f_status text := nullif(filters ->> 'status', '');
  f_owner text := nullif(filters ->> 'owner', '');
  f_lead text := nullif(filters ->> 'leadCode', '');
  f_invoice text := nullif(filters ->> 'invoiceCode', '');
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
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT
      c.*,
      ti.invoice_date,
      ti.total::text AS invoice_total,
      ti.currency AS invoice_currency,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      l.email AS lead_email,
      l.phone AS lead_phone
    FROM app.delivery_challans AS c
    JOIN app.tax_invoices AS ti ON ti.tenant_id = c.tenant_id AND ti.id = c.tax_invoice_id
    JOIN app.leads AS l ON l.tenant_id = c.tenant_id AND l.id = c.lead_id
    WHERE c.tenant_id = p_tenant_id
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
      AND (f_invoice IS NULL OR b.invoice_code = f_invoice)
      AND (f_from IS NULL OR b.challan_date >= f_from)
      AND (f_to IS NULL OR b.challan_date <= f_to)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t(term)
        WHERE NOT (
          b.challan_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_org ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_email ILIKE '%' || app.escape_like(t.term) || '%'
          OR (b.lead_first || ' ' || b.lead_last) ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.contact_person ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.tracking_number ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.items::text ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'summary', jsonb_build_object(
      'createdCount', (SELECT count(*) FROM filtered WHERE status = 'Created'),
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
        jsonb_agg(app.delivery_challan_json(to_jsonb(pg)) ORDER BY pg.created_at DESC, pg.challan_number DESC),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, challan_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Issued tax invoices for the challan form, with how many challans each already has and whether every readable
-- line has been fully dispatched. Filters: search (invoice number, lead ID, customer, lead contact), leadCode.
CREATE OR REPLACE FUNCTION public.tenant_delivery_challan_eligible_invoices(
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
      ti.id,
      ti.invoice_code,
      ti.customer_name,
      ti.invoice_date,
      ti.total,
      ti.currency,
      ti.details,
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
            'currency', pg.currency,
            'challanCount', (
              SELECT count(*) FROM app.delivery_challans AS c
              WHERE c.tenant_id = p_tenant_id AND c.tax_invoice_id = pg.id AND c.status = 'Created'
            ),
            'fullyDispatched', (
              EXISTS (
                SELECT 1 FROM jsonb_array_elements(app.invoice_challan_lines(pg.details)) AS ln
                WHERE ln ->> 'quantity' IS NOT NULL
              )
              AND NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements(app.invoice_challan_lines(pg.details)) AS ln
                LEFT JOIN app.challan_dispatched_lines(p_tenant_id, pg.id) AS d ON d.line_no = (ln ->> 'line')::integer
                WHERE ln ->> 'quantity' IS NULL OR (ln ->> 'quantity')::numeric - coalesce(d.qty, 0) > 0
              )
            )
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

REVOKE ALL ON FUNCTION public.tenant_delivery_challan_prefill(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_delivery_challan_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_delivery_challan_cancel(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_delivery_challans_query(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_delivery_challan_eligible_invoices(uuid, jsonb, integer, integer) FROM PUBLIC;

DO $$
DECLARE
  signature text;
  signatures text[] := ARRAY[
    'public.tenant_delivery_challan_prefill(uuid, text)',
    'public.tenant_delivery_challan_create(uuid, text, text, jsonb)',
    'public.tenant_delivery_challan_cancel(uuid, text, text)',
    'public.tenant_delivery_challans_query(uuid, jsonb, integer, integer)',
    'public.tenant_delivery_challan_eligible_invoices(uuid, jsonb, integer, integer)'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.delivery_challans FROM anon';
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.delivery_challans FROM authenticated';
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
