-- Orders are created from accepted quotations. A tax invoice is issued only after the order is
-- recorded as dispatched or received by the customer.
-- Scope: app.order_trackings quotation link and optional invoice, app.order_invoice_settings,
-- quotation prefill/create, invoice generation, send marking, and journey refs.
-- Design notes:
--   * A new order names an Accepted quotation that has a lead and amounts. One order per quotation.
--   * Existing orders keep their invoice link. New orders start with no invoice.
--   * Dispatched means a completed Delivery / Handover, dispatch, ship or fulfillment stage, or a
--     created challan on the order's invoice. Received means a completed Customer Acceptance or
--     received/receipt stage. These are recorded stage times, not independent delivery proof.
--   * Automatic invoice generation is off until an administrator enables it. When it is on, completing
--     the receipt stage issues the invoice from the quotation snapshot. The platform cannot send
--     email; the invoice is stored as Not sent until a person marks it sent.
--   * Manual invoices are issued from the invoice screen by choosing an eligible order. Amounts and
--     customer details are read from the order and quotation.
-- Rollback: restore 0040 functions, drop the new RPCs and settings table, and restore NOT NULL on
--   tax_invoice_id only if every order still has an invoice. Rolling back after new orders exist
--   needs a reviewed plan.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 with explicit authorization.
--   Dry run of the table change rolled back and kept OT-000001 linked to INV-000001. After apply: invoice
--   column is nullable, settings RLS is forced, anon cannot execute create, existing order still loads.

ALTER TABLE app.order_trackings
  ADD COLUMN IF NOT EXISTS quotation_id uuid,
  ADD COLUMN IF NOT EXISTS quotation_code text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS invoice_send_status text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS invoice_sent_at timestamptz;

ALTER TABLE app.order_trackings ALTER COLUMN tax_invoice_id DROP NOT NULL;
ALTER TABLE app.order_trackings ALTER COLUMN invoice_date DROP NOT NULL;
ALTER TABLE app.order_trackings DROP CONSTRAINT IF EXISTS order_trackings_tenant_invoice_unique;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_trackings_quotation_fk'
  ) THEN
    ALTER TABLE app.order_trackings
      ADD CONSTRAINT order_trackings_quotation_fk
      FOREIGN KEY (tenant_id, quotation_id) REFERENCES app.quotations (tenant_id, id);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS order_trackings_tenant_invoice_uidx
  ON app.order_trackings (tenant_id, tax_invoice_id)
  WHERE tax_invoice_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS order_trackings_tenant_quotation_uidx
  ON app.order_trackings (tenant_id, quotation_id)
  WHERE quotation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS order_trackings_quotation_code_trgm_idx
  ON app.order_trackings USING gin (quotation_code extensions.gin_trgm_ops);

ALTER TABLE app.order_trackings DROP CONSTRAINT IF EXISTS order_trackings_send_status_check;
ALTER TABLE app.order_trackings
  ADD CONSTRAINT order_trackings_send_status_check
  CHECK (invoice_send_status IN ('', 'Not sent', 'Marked sent'));

CREATE TABLE IF NOT EXISTS app.order_invoice_settings (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  auto_generate boolean NOT NULL DEFAULT false,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_invoice_settings_actor_check CHECK (char_length(updated_by) <= 254)
);

ALTER TABLE app.order_invoice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_invoice_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_invoice_settings_tenant_isolation ON app.order_invoice_settings;
CREATE POLICY order_invoice_settings_tenant_isolation ON app.order_invoice_settings
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
REVOKE ALL ON app.order_invoice_settings FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.guard_order_trackings()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  changeable text[] := ARRAY[
    'assigned_to', 'courier_name', 'tracking_number', 'remarks', 'status', 'started_at', 'completed_at', 'updated_at',
    'tax_invoice_id', 'invoice_code', 'invoice_date', 'invoice_send_status', 'invoice_sent_at',
    'order_code'
  ];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'order tracking records cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF OLD.tax_invoice_id IS NOT NULL AND NEW.tax_invoice_id IS DISTINCT FROM OLD.tax_invoice_id THEN
    RAISE EXCEPTION 'the invoice link and snapshot of an order tracking record cannot be changed' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - changeable) IS DISTINCT FROM (to_jsonb(OLD) - changeable) THEN
    RAISE EXCEPTION 'the invoice link and snapshot of an order tracking record cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.order_stage_role(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(p_name) ~ '(accept|received|receipt)' THEN 'receipt'
    WHEN lower(p_name) ~ '(deliver|handover|dispatch|ship)' THEN 'dispatch'
    ELSE ''
  END;
$$;

CREATE OR REPLACE FUNCTION app.order_fulfillment(p_tenant_id uuid, p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  dispatched boolean := false;
  received boolean := false;
BEGIN
  SELECT * INTO o FROM app.order_trackings WHERE tenant_id = p_tenant_id AND id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('dispatched', false, 'received', false);
  END IF;
  SELECT coalesce(bool_or(s.status = 'Completed' AND app.order_stage_role(s.name) = 'dispatch'), false),
         coalesce(bool_or(s.status = 'Completed' AND app.order_stage_role(s.name) = 'receipt'), false)
    INTO dispatched, received
  FROM app.order_tracking_stages AS s
  WHERE s.tenant_id = p_tenant_id AND s.order_id = p_order_id;
  IF NOT dispatched AND o.tax_invoice_id IS NOT NULL THEN
    dispatched := EXISTS (
      SELECT 1 FROM app.delivery_challans AS c
      WHERE c.tenant_id = p_tenant_id AND c.tax_invoice_id = o.tax_invoice_id AND c.status = 'Created'
    );
  END IF;
  IF received THEN
    dispatched := true;
  END IF;
  RETURN jsonb_build_object('dispatched', dispatched, 'received', received);
END;
$$;

CREATE OR REPLACE FUNCTION app.order_quotation_defaults(p_quotation app.quotations, p_lead app.leads)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  products text;
  quantities text;
BEGIN
  SELECT left(string_agg(DISTINCT nullif(btrim(ln ->> 'name'), ''), ', '), 1000),
         left(string_agg(nullif(btrim(ln ->> 'quantityText'), ''), ', '), 200)
  INTO products, quantities
  FROM jsonb_array_elements(app.invoice_challan_lines(p_quotation.details)) AS ln;

  RETURN jsonb_build_object(
    'contactPerson', left(coalesce(app.invoice_detail_value(p_quotation.details, 'Contact person'), nullif(btrim(p_lead.first_name || ' ' || p_lead.last_name), ''), ''), 160),
    'contactMobile', left(coalesce(app.invoice_detail_value(p_quotation.details, 'Contact mobile'), nullif(btrim(p_lead.phone), ''), ''), 40),
    'email', left(coalesce(nullif(btrim(p_quotation.customer_email), ''), app.invoice_detail_value(p_quotation.details, 'Customer email'), nullif(btrim(p_lead.email), ''), ''), 254),
    'billingAddress', left(coalesce(app.invoice_detail_value(p_quotation.details, 'Billing address'), nullif(btrim(p_lead.address), ''), ''), 500),
    'shippingAddress', left(coalesce(app.invoice_detail_value(p_quotation.details, 'Shipping address'), ''), 500),
    'productDetails', coalesce(products, nullif(btrim(p_quotation.subject), ''), ''),
    'quantity', coalesce(quantities, ''),
    'courierName', '',
    'trackingNumber', '',
    'courierSource', '',
    'trackingSource', '',
    'orderDate', p_quotation.quotation_date::text
  );
END;
$$;

CREATE OR REPLACE FUNCTION app.order_invoice_settings_json(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  s app.order_invoice_settings%ROWTYPE;
BEGIN
  SELECT * INTO s FROM app.order_invoice_settings WHERE tenant_id = p_tenant_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('autoGenerate', false, 'updatedAt', NULL, 'updatedBy', '');
  END IF;
  RETURN jsonb_build_object('autoGenerate', s.auto_generate, 'updatedAt', s.updated_at, 'updatedBy', s.updated_by);
END;
$$;

CREATE OR REPLACE FUNCTION app.generate_order_invoice(
  p_tenant_id uuid,
  p_order_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_timezone text
)
RETURNS app.tax_invoices
LANGUAGE plpgsql
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  q app.quotations%ROWTYPE;
  ld app.leads%ROWTYPE;
  created app.tax_invoices%ROWTYPE;
  next_number bigint;
  today date := app.order_today(p_timezone);
  fulfillment jsonb;
BEGIN
  SELECT * INTO o FROM app.order_trackings WHERE tenant_id = p_tenant_id AND id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  IF o.tax_invoice_id IS NOT NULL THEN
    RAISE EXCEPTION 'invoice_exists' USING ERRCODE = '23505';
  END IF;
  fulfillment := app.order_fulfillment(p_tenant_id, o.id);
  IF coalesce((fulfillment ->> 'dispatched')::boolean, false) IS NOT TRUE
     AND coalesce((fulfillment ->> 'received')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'order_not_fulfilled' USING ERRCODE = '23514';
  END IF;
  IF o.quotation_id IS NULL THEN
    RAISE EXCEPTION 'quotation_required' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO q FROM app.quotations WHERE tenant_id = p_tenant_id AND id = o.quotation_id;
  IF NOT FOUND OR q.lead_id IS NULL OR q.subtotal IS NULL OR q.tax_amount IS NULL OR q.total IS NULL THEN
    RAISE EXCEPTION 'quotation_incomplete' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO ld FROM app.leads WHERE tenant_id = p_tenant_id AND id = o.lead_id;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.tax_invoices:' || p_tenant_id::text, 0));
  SELECT coalesce(max(invoice_number), 0) + 1 INTO next_number FROM app.tax_invoices WHERE tenant_id = p_tenant_id;

  INSERT INTO app.tax_invoices (
    tenant_id, invoice_number, lead_id, customer_name, invoice_date, currency,
    subtotal, tax_amount, total, notes, details, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id, next_number, o.lead_id, o.customer_name, today, o.currency,
    q.subtotal, q.tax_amount, q.total,
    left('Issued from order ' || o.order_code || ' and quotation ' || o.quotation_code, 2000),
    q.details, p_owner_ref, p_owner_name
  )
  RETURNING * INTO created;

  UPDATE app.order_trackings
  SET tax_invoice_id = created.id,
      invoice_code = created.invoice_code,
      invoice_date = created.invoice_date,
      invoice_send_status = 'Not sent',
      updated_at = now()
  WHERE id = o.id;

  INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, new_value, actor_name)
  VALUES (p_tenant_id, o.id, 'Tax invoice generated from order', created.invoice_code, p_owner_name);

  RETURN created;
END;
$$;

CREATE OR REPLACE FUNCTION app.order_tracking_json(p_tenant_id uuid, p_order_id uuid, p_detail boolean, p_today date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  inv app.tax_invoices%ROWTYPE;
  ld app.leads%ROWTYPE;
  m record;
  stage_list jsonb;
  paid numeric := 0;
  result jsonb;
  fulfillment jsonb;
BEGIN
  SELECT * INTO o FROM app.order_trackings AS t WHERE t.tenant_id = p_tenant_id AND t.id = p_order_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF o.tax_invoice_id IS NOT NULL THEN
    SELECT * INTO inv FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.id = o.tax_invoice_id;
  END IF;
  SELECT * INTO ld FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = o.lead_id;
  SELECT * INTO m FROM app.order_tracking_metrics(p_tenant_id, p_order_id) AS x;
  fulfillment := app.order_fulfillment(p_tenant_id, p_order_id);

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'key', s.stage_key,
        'name', s.name,
        'sequence', s.sequence,
        'required', s.required,
        'status', s.status,
        'expectedHours', s.expected_hours,
        'startedAt', s.started_at,
        'dueAt', s.due_at,
        'completedAt', s.completed_at,
        'assignedTo', s.assigned_to,
        'notes', s.notes,
        'details', s.details,
        'actualHours', CASE WHEN s.started_at IS NULL THEN NULL
          ELSE round((extract(epoch FROM (coalesce(s.completed_at, now()) - s.started_at)) / 3600)::numeric, 2) END,
        'delayHours', CASE WHEN s.started_at IS NULL OR s.expected_hours IS NULL THEN NULL
          ELSE round(greatest(extract(epoch FROM (coalesce(s.completed_at, now()) - s.started_at)) / 3600 - s.expected_hours, 0)::numeric, 2) END
      )
      ORDER BY s.sequence
    ),
    '[]'::jsonb
  )
  INTO stage_list
  FROM app.order_tracking_stages AS s
  WHERE s.tenant_id = p_tenant_id AND s.order_id = p_order_id;

  result := jsonb_build_object(
    'code', o.order_code,
    'status', o.status,
    'orderDate', o.order_date,
    'invoiceDate', coalesce(o.invoice_date::text, ''),
    'customerName', o.customer_name,
    'assignedTo', o.assigned_to,
    'contactPerson', o.contact_person,
    'contactMobile', o.contact_mobile,
    'email', o.email,
    'billingAddress', o.billing_address,
    'shippingAddress', o.shipping_address,
    'productDetails', o.product_details,
    'quantity', o.quantity_text,
    'invoiceValue', o.invoice_value::text,
    'currency', o.currency,
    'courierName', o.courier_name,
    'trackingNumber', o.tracking_number,
    'remarks', o.remarks,
    'workflowTemplate', o.workflow_template,
    'workflowVersion', o.workflow_version,
    'startedAt', o.started_at,
    'completedAt', o.completed_at,
    'ownerRef', o.owner_ref,
    'ownerName', o.owner_name,
    'createdAt', o.created_at,
    'updatedAt', o.updated_at,
    'progress', m.progress,
    'delayed', m.delayed,
    'quotationCode', o.quotation_code,
    'dispatched', coalesce((fulfillment ->> 'dispatched')::boolean, false),
    'received', coalesce((fulfillment ->> 'received')::boolean, false),
    'invoiceSendStatus', o.invoice_send_status,
    'currentStage', CASE WHEN m.current_key IS NULL THEN NULL
      ELSE jsonb_build_object('key', m.current_key, 'name', m.current_name, 'status', m.current_status) END,
    'taxInvoice', CASE WHEN o.tax_invoice_id IS NULL THEN NULL ELSE jsonb_build_object(
      'code', inv.invoice_code,
      'date', inv.invoice_date,
      'total', inv.total::text,
      'currency', inv.currency,
      'status', inv.status
    ) END,
    'lead', jsonb_build_object(
      'code', ld.lead_code,
      'name', btrim(ld.first_name || ' ' || ld.last_name),
      'organization', ld.organization,
      'email', ld.email,
      'phone', ld.phone
    ),
    'stages', stage_list
  );

  IF NOT p_detail THEN
    RETURN result;
  END IF;

  IF o.tax_invoice_id IS NOT NULL THEN
    SELECT coalesce(sum(p.amount), 0) INTO paid
    FROM app.payments AS p
    WHERE p.tenant_id = p_tenant_id AND p.tax_invoice_id = inv.id AND p.status = 'Received';
  END IF;

  RETURN result || jsonb_build_object(
    'activities', (
      SELECT coalesce(jsonb_agg(a.payload ORDER BY a.seq DESC), '[]'::jsonb)
      FROM (
        SELECT
          x.seq,
          jsonb_build_object(
            'id', x.id,
            'stageKey', x.stage_key,
            'stageName', (
              SELECT s.name FROM app.order_tracking_stages AS s
              WHERE s.tenant_id = x.tenant_id AND s.order_id = x.order_id AND s.stage_key = x.stage_key
            ),
            'action', x.action,
            'previousValue', x.previous_value,
            'newValue', x.new_value,
            'actor', x.actor_name,
            'at', x.created_at
          ) AS payload
        FROM app.order_tracking_activities AS x
        WHERE x.tenant_id = p_tenant_id AND x.order_id = p_order_id
        ORDER BY x.seq DESC
        LIMIT 200
      ) AS a
    ),
    'links', jsonb_build_object(
      'payment', app.invoice_payment_json(coalesce(inv.total, o.invoice_value), paid, inv.due_date, p_today),
      'dispatch', CASE WHEN o.tax_invoice_id IS NULL THEN '[]'::jsonb ELSE app.invoice_dispatch_lines(p_tenant_id, inv.id, inv.details) END,
      'challans', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'code', c.challan_code, 'status', c.status, 'date', c.challan_date,
          'dispatchedThrough', c.dispatched_through, 'trackingNumber', c.tracking_number,
          'goods', (
            SELECT string_agg(left(btrim(coalesce(it ->> 'name', '')), 80) || ' x ' || coalesce(it ->> 'quantity', ''), ', ')
            FROM jsonb_array_elements(c.items) AS it
          )
        ) ORDER BY c.challan_number DESC), '[]'::jsonb)
        FROM app.delivery_challans AS c
        WHERE c.tenant_id = p_tenant_id AND o.tax_invoice_id IS NOT NULL AND c.tax_invoice_id = o.tax_invoice_id
      ),
      'eWaybills', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'code', w.e_waybill_code,
          'status', CASE WHEN w.status = 'Cancelled' THEN 'Cancelled'
            WHEN w.valid_until IS NOT NULL AND w.valid_until < p_today THEN 'Expired' ELSE 'Active' END,
          'ewbNumber', w.ewb_number, 'validUntil', w.valid_until,
          'transporterName', coalesce(w.transporter_name, ''), 'vehicleNumber', coalesce(w.vehicle_number, '')
        ) ORDER BY w.e_waybill_number DESC), '[]'::jsonb)
        FROM app.e_waybills AS w
        WHERE w.tenant_id = p_tenant_id AND o.tax_invoice_id IS NOT NULL AND w.tax_invoice_id = o.tax_invoice_id
      ),
      'eInvoices', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'code', e.e_invoice_code, 'status', e.status, 'ackNumber', coalesce(e.ack_number, '')
        ) ORDER BY e.e_invoice_number DESC), '[]'::jsonb)
        FROM app.e_invoices AS e
        WHERE e.tenant_id = p_tenant_id AND o.tax_invoice_id IS NOT NULL AND e.tax_invoice_id = o.tax_invoice_id
      )
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_tracking_eligible_quotations(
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
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  row_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  today date;
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  today := app.order_today(p_timezone);
  terms := CASE WHEN f_search IS NULL THEN ARRAY[]::text[] ELSE (regexp_split_to_array(f_search, '\s+'))[1:6] END;

  WITH filtered AS (
    SELECT q.*, l.lead_code, l.first_name AS lead_first, l.last_name AS lead_last, l.organization AS lead_org, l.email AS lead_email
    FROM app.quotations AS q
    JOIN app.leads AS l ON l.tenant_id = q.tenant_id AND l.id = q.lead_id
    WHERE q.tenant_id = p_tenant_id
      AND q.status = 'Accepted'
      AND q.lead_id IS NOT NULL
      AND q.total IS NOT NULL AND q.total > 0
      AND NOT (q.status IN ('Draft', 'Sent') AND q.expiry_date < today)
      AND NOT EXISTS (SELECT 1 FROM app.order_trackings AS o WHERE o.tenant_id = q.tenant_id AND o.quotation_id = q.id)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t (term)
        WHERE NOT (
          q.quotation_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR q.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.organization ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.email ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'code', pg.quotation_code,
        'leadCode', pg.lead_code,
        'leadName', btrim(pg.lead_first || ' ' || pg.lead_last),
        'leadOrganization', pg.lead_org,
        'leadEmail', pg.lead_email,
        'customerName', pg.customer_name,
        'quotationDate', pg.quotation_date,
        'total', pg.total::text,
        'currency', pg.currency,
        'subject', pg.subject
      ) ORDER BY pg.created_at DESC, pg.quotation_number DESC), '[]'::jsonb)
      FROM (SELECT * FROM filtered ORDER BY created_at DESC, quotation_number DESC LIMIT row_limit OFFSET row_offset) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_tracking_prefill_quotation(
  p_tenant_id uuid,
  p_quotation_code text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  q app.quotations%ROWTYPE;
  ld app.leads%ROWTYPE;
  workflow jsonb;
  today date;
BEGIN
  IF p_tenant_id IS NULL OR p_quotation_code IS NULL THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  today := app.order_today(p_timezone);
  SELECT * INTO q FROM app.quotations WHERE tenant_id = p_tenant_id AND quotation_code = p_quotation_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF q.status <> 'Accepted' THEN
    RAISE EXCEPTION 'quotation_not_accepted' USING ERRCODE = '23514';
  END IF;
  IF q.lead_id IS NULL OR q.total IS NULL OR q.total <= 0 THEN
    RAISE EXCEPTION 'quotation_incomplete' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO ld FROM app.leads WHERE tenant_id = p_tenant_id AND id = q.lead_id;
  workflow := public.tenant_order_tracking_workflow_get(p_tenant_id);
  RETURN jsonb_build_object(
    'quotation', jsonb_build_object(
      'code', q.quotation_code,
      'date', q.quotation_date,
      'status', q.status,
      'customerName', q.customer_name,
      'total', q.total::text,
      'currency', q.currency,
      'subject', q.subject
    ),
    'lead', jsonb_build_object(
      'code', ld.lead_code,
      'name', btrim(ld.first_name || ' ' || ld.last_name),
      'organization', ld.organization,
      'email', ld.email,
      'phone', ld.phone,
      'address', ld.address
    ),
    'details', app.order_quotation_defaults(q, ld),
    'today', today,
    'workflow', workflow,
    'existingOrder', (SELECT o.order_code FROM app.order_trackings AS o WHERE o.tenant_id = p_tenant_id AND o.quotation_id = q.id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_tracking_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_payload jsonb,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  q app.quotations%ROWTYPE;
  ld app.leads%ROWTYPE;
  workflow jsonb;
  defaults jsonb;
  today date;
  order_date date;
  next_number bigint;
  created app.order_trackings%ROWTYPE;
  stage_row record;
  wanted jsonb;
  stage_pos integer := 0;
  hours numeric;
  courier text;
  tracking text;
  assigned text := btrim(coalesce(p_payload ->> 'assignedTo', ''));
  remark text := btrim(coalesce(p_payload ->> 'remarks', ''));
BEGIN
  IF p_tenant_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(coalesce(p_payload -> 'stages', '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  today := app.order_today(p_timezone);

  BEGIN
    order_date := (p_payload ->> 'orderDate')::date;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'invalid_order_date' USING ERRCODE = '22023';
  END;
  IF order_date IS NULL OR order_date > today THEN
    RAISE EXCEPTION 'invalid_order_date' USING ERRCODE = '22023';
  END IF;
  IF char_length(assigned) > 120 OR char_length(remark) > 2000 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO q FROM app.quotations
  WHERE tenant_id = p_tenant_id AND quotation_code = p_payload ->> 'quotationCode'
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF q.status <> 'Accepted' THEN
    RAISE EXCEPTION 'quotation_not_accepted' USING ERRCODE = '23514';
  END IF;
  IF q.lead_id IS NULL OR q.total IS NULL OR q.total <= 0 OR q.subtotal IS NULL OR q.tax_amount IS NULL THEN
    RAISE EXCEPTION 'quotation_incomplete' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM app.order_trackings AS o WHERE o.tenant_id = p_tenant_id AND o.quotation_id = q.id) THEN
    RAISE EXCEPTION 'order_exists' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO ld FROM app.leads WHERE tenant_id = p_tenant_id AND id = q.lead_id;
  defaults := app.order_quotation_defaults(q, ld);
  workflow := public.tenant_order_tracking_workflow_get(p_tenant_id);

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(coalesce(p_payload -> 'stages', '[]'::jsonb)) AS w
    WHERE jsonb_typeof(w) <> 'object'
      OR NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(workflow -> 'stages') AS d
        WHERE d ->> 'id' = w ->> 'id' AND (d ->> 'enabled')::boolean
      )
  ) THEN
    RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
  END IF;

  courier := btrim(coalesce(p_payload ->> 'courierName', defaults ->> 'courierName', ''));
  tracking := btrim(coalesce(p_payload ->> 'trackingNumber', defaults ->> 'trackingNumber', ''));
  IF char_length(courier) > 160 OR char_length(tracking) > 120 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.order_trackings:' || p_tenant_id::text, 0));
  SELECT coalesce(max(order_number), 0) + 1 INTO next_number FROM app.order_trackings WHERE tenant_id = p_tenant_id;

  INSERT INTO app.order_trackings (
    tenant_id, order_number, quotation_id, quotation_code, tax_invoice_id, lead_id, invoice_code, customer_name,
    invoice_date, order_date, assigned_to, contact_person, contact_mobile, email, billing_address, shipping_address,
    product_details, quantity_text, invoice_value, currency, courier_name, tracking_number, remarks,
    workflow_template, workflow_version, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id, next_number, q.id, q.quotation_code, NULL, q.lead_id, '', q.customer_name,
    NULL, order_date, assigned, defaults ->> 'contactPerson', defaults ->> 'contactMobile', defaults ->> 'email',
    defaults ->> 'billingAddress', defaults ->> 'shippingAddress', defaults ->> 'productDetails',
    defaults ->> 'quantity', q.total, q.currency, courier, tracking, remark, workflow ->> 'template',
    (workflow ->> 'version')::integer, p_owner_ref, p_owner_name
  )
  RETURNING * INTO created;

  FOR stage_row IN
    SELECT d.value AS def FROM jsonb_array_elements(workflow -> 'stages') WITH ORDINALITY AS d (value, n)
    WHERE (d.value ->> 'enabled')::boolean
    ORDER BY d.n
  LOOP
    wanted := (
      SELECT w FROM jsonb_array_elements(coalesce(p_payload -> 'stages', '[]'::jsonb)) AS w
      WHERE w ->> 'id' = stage_row.def ->> 'id' LIMIT 1
    );
    IF NOT (stage_row.def ->> 'required')::boolean AND wanted IS NOT NULL AND wanted -> 'included' = 'false'::jsonb THEN
      CONTINUE;
    END IF;
    hours := NULL;
    IF wanted IS NOT NULL AND wanted ? 'expectedHours' THEN
      IF jsonb_typeof(wanted -> 'expectedHours') = 'number' THEN
        hours := (wanted ->> 'expectedHours')::numeric;
      ELSIF jsonb_typeof(wanted -> 'expectedHours') <> 'null' THEN
        RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(stage_row.def -> 'defaultExpectedHours') = 'number' THEN
      hours := (stage_row.def ->> 'defaultExpectedHours')::numeric;
    END IF;
    IF hours IS NOT NULL AND (hours <= 0 OR hours > 8760) THEN
      RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
    END IF;
    stage_pos := stage_pos + 1;
    INSERT INTO app.order_tracking_stages (tenant_id, order_id, stage_key, name, sequence, required, expected_hours)
    VALUES (
      p_tenant_id, created.id, stage_row.def ->> 'id', btrim(stage_row.def ->> 'name'), stage_pos,
      (stage_row.def ->> 'required')::boolean, hours
    );
  END LOOP;

  INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, new_value, actor_name)
  VALUES (p_tenant_id, created.id, 'Order tracking created from quotation', q.quotation_code, p_owner_name);

  RETURN app.order_tracking_json(p_tenant_id, created.id, true, today);
END;
$$;

-- Keep the previous stage-update body and add automatic invoice generation after a receipt stage.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_stage_update(
  p_tenant_id uuid,
  p_code text,
  p_stage_key text,
  p_payload jsonb,
  p_actor text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  st app.order_tracking_stages%ROWTYPE;
  changed app.order_tracking_stages%ROWTYPE;
  new_status text := p_payload ->> 'status';
  new_started timestamptz;
  new_completed timestamptz;
  new_hours numeric;
  new_assigned text;
  new_notes text;
  new_details jsonb;
  confirm boolean := coalesce(p_payload ->> 'confirmReopen', 'false') = 'true';
  before_snapshot text;
  after_snapshot text;
  order_status text;
  first_start timestamptz;
  last_done timestamptz;
  new_courier text;
  new_tracking text;
  auto_on boolean := false;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_stage_key IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
     OR new_status IS NULL OR new_status NOT IN ('Pending', 'In Progress', 'Completed', 'Skipped')
     OR char_length(btrim(coalesce(p_actor, ''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO o FROM app.order_trackings AS t WHERE t.tenant_id = p_tenant_id AND t.order_code = p_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO st FROM app.order_tracking_stages AS s
  WHERE s.tenant_id = p_tenant_id AND s.order_id = o.id AND s.stage_key = p_stage_key FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  before_snapshot := app.order_stage_snapshot(st);

  new_assigned := CASE WHEN p_payload ? 'assignedTo' THEN btrim(coalesce(p_payload ->> 'assignedTo', '')) ELSE st.assigned_to END;
  new_notes := CASE WHEN p_payload ? 'notes' THEN btrim(coalesce(p_payload ->> 'notes', '')) ELSE st.notes END;
  new_details := CASE WHEN p_payload ? 'details' THEN p_payload -> 'details' ELSE st.details END;
  IF char_length(new_assigned) > 120 OR char_length(new_notes) > 1200 OR NOT app.valid_order_stage_details(new_details) THEN
    RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
  END IF;
  IF p_payload ? 'expectedHours' THEN
    IF jsonb_typeof(p_payload -> 'expectedHours') = 'null' THEN
      new_hours := NULL;
    ELSIF jsonb_typeof(p_payload -> 'expectedHours') = 'number' THEN
      new_hours := (p_payload ->> 'expectedHours')::numeric;
      IF new_hours <= 0 OR new_hours > 8760 THEN
        RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
    END IF;
  ELSE
    new_hours := st.expected_hours;
  END IF;

  IF new_status = 'Skipped' THEN
    IF st.required THEN
      RAISE EXCEPTION 'stage_required' USING ERRCODE = '23514';
    END IF;
    IF st.status <> 'Pending' THEN
      RAISE EXCEPTION 'invalid_stage_transition' USING ERRCODE = '23514';
    END IF;
    new_started := NULL;
    new_completed := NULL;
  ELSE
    BEGIN
      new_started := CASE WHEN new_status = 'Pending' THEN NULL ELSE (p_payload ->> 'startedAt')::timestamptz END;
      new_completed := CASE WHEN new_status = 'Completed' THEN (p_payload ->> 'completedAt')::timestamptz ELSE NULL END;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'invalid_stage_times' USING ERRCODE = '22023';
    END;
    IF new_status <> 'Pending' AND new_started IS NULL THEN
      RAISE EXCEPTION 'invalid_stage_times' USING ERRCODE = '22023';
    END IF;
    IF new_status = 'Completed' AND (new_completed IS NULL OR new_completed < new_started) THEN
      RAISE EXCEPTION 'invalid_stage_times' USING ERRCODE = '22023';
    END IF;
    IF new_started > now() + interval '5 minutes' OR new_completed > now() + interval '5 minutes' THEN
      RAISE EXCEPTION 'stage_time_in_future' USING ERRCODE = '23514';
    END IF;
    IF new_status IN ('In Progress', 'Completed') AND EXISTS (
      SELECT 1 FROM app.order_tracking_stages AS e
      WHERE e.tenant_id = p_tenant_id AND e.order_id = o.id AND e.sequence < st.sequence
        AND e.status NOT IN ('Completed', 'Skipped')
    ) THEN
      RAISE EXCEPTION 'previous_stage_incomplete' USING ERRCODE = '23514';
    END IF;
    IF new_status <> 'Completed' AND EXISTS (
      SELECT 1 FROM app.order_tracking_stages AS e
      WHERE e.tenant_id = p_tenant_id AND e.order_id = o.id AND e.sequence > st.sequence
        AND e.status IN ('In Progress', 'Completed')
    ) AND NOT confirm THEN
      RAISE EXCEPTION 'reopen_confirmation_required' USING ERRCODE = '23514';
    END IF;
  END IF;

  UPDATE app.order_tracking_stages AS s
  SET status = new_status,
      started_at = new_started,
      completed_at = new_completed,
      expected_hours = new_hours,
      due_at = CASE WHEN new_started IS NOT NULL AND new_hours IS NOT NULL THEN new_started + new_hours * interval '1 hour' END,
      assigned_to = new_assigned,
      notes = new_notes,
      details = new_details,
      updated_at = now()
  WHERE s.id = st.id
  RETURNING s.* INTO changed;

  after_snapshot := app.order_stage_snapshot(changed);
  IF after_snapshot IS DISTINCT FROM before_snapshot THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, stage_key, action, previous_value, new_value, actor_name)
    VALUES (
      p_tenant_id, o.id, st.stage_key,
      CASE
        WHEN st.status = 'Completed' AND new_status <> 'Completed' THEN 'Stage reopened'
        WHEN st.status = 'Pending' AND new_status = 'Skipped' THEN 'Optional stage skipped'
        WHEN st.status <> new_status THEN 'Stage status changed'
        ELSE 'Stage details updated'
      END,
      before_snapshot, after_snapshot, btrim(p_actor)
    );
  END IF;

  new_courier := coalesce(nullif(btrim(new_details ->> 'courierName'), ''), o.courier_name);
  new_tracking := coalesce(nullif(btrim(new_details ->> 'trackingNumber'), ''), o.tracking_number);
  IF new_courier <> o.courier_name OR new_tracking <> o.tracking_number THEN
    IF char_length(new_courier) > 160 OR char_length(new_tracking) > 120 THEN
      RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
    END IF;
    UPDATE app.order_trackings SET courier_name = new_courier, tracking_number = new_tracking, updated_at = now()
    WHERE id = o.id;
  END IF;

  order_status := app.order_tracking_status(p_tenant_id, o.id);
  SELECT min(s.started_at), max(s.completed_at) INTO first_start, last_done
  FROM app.order_tracking_stages AS s WHERE s.tenant_id = p_tenant_id AND s.order_id = o.id;
  UPDATE app.order_trackings
  SET status = order_status,
      started_at = first_start,
      completed_at = CASE WHEN order_status = 'Completed' THEN coalesce(last_done, now()) END,
      updated_at = now()
  WHERE id = o.id;
  IF order_status = 'Completed' AND o.status <> 'Completed' THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Order completed', o.status, order_status, btrim(p_actor));
  ELSIF o.status = 'Completed' AND order_status <> 'Completed' THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Order reopened', o.status, order_status, btrim(p_actor));
  END IF;

  SELECT coalesce(s.auto_generate, false) INTO auto_on FROM app.order_invoice_settings AS s WHERE s.tenant_id = p_tenant_id;
  IF auto_on AND o.tax_invoice_id IS NULL AND o.quotation_id IS NOT NULL
     AND coalesce((app.order_fulfillment(p_tenant_id, o.id) ->> 'received')::boolean, false) THEN
    PERFORM app.generate_order_invoice(p_tenant_id, o.id, left(btrim(p_actor), 254), btrim(p_actor), p_timezone);
  END IF;

  RETURN app.order_tracking_json(p_tenant_id, o.id, true, app.order_today(p_timezone));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_invoice_settings_get(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  RETURN app.order_invoice_settings_json(p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_invoice_settings_save(
  p_tenant_id uuid,
  p_auto_generate boolean,
  p_actor text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL OR p_auto_generate IS NULL THEN
    RAISE EXCEPTION 'invalid_invoice_settings' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  INSERT INTO app.order_invoice_settings (tenant_id, auto_generate, updated_by)
  VALUES (p_tenant_id, p_auto_generate, left(coalesce(p_actor, ''), 254))
  ON CONFLICT (tenant_id) DO UPDATE
    SET auto_generate = EXCLUDED.auto_generate, updated_by = EXCLUDED.updated_by, updated_at = now();
  RETURN app.order_invoice_settings_json(p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_invoice_eligible(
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
  row_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  terms := CASE WHEN f_search IS NULL THEN ARRAY[]::text[] ELSE (regexp_split_to_array(f_search, '\s+'))[1:6] END;

  WITH filtered AS (
    SELECT o.*, l.lead_code
    FROM app.order_trackings AS o
    JOIN app.leads AS l ON l.tenant_id = o.tenant_id AND l.id = o.lead_id
    WHERE o.tenant_id = p_tenant_id
      AND o.tax_invoice_id IS NULL
      AND o.quotation_id IS NOT NULL
      AND (
        coalesce((app.order_fulfillment(o.tenant_id, o.id) ->> 'dispatched')::boolean, false)
        OR coalesce((app.order_fulfillment(o.tenant_id, o.id) ->> 'received')::boolean, false)
      )
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t (term)
        WHERE NOT (
          o.order_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR o.quotation_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR o.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'code', pg.order_code,
        'quotationCode', pg.quotation_code,
        'leadCode', pg.lead_code,
        'customerName', pg.customer_name,
        'orderDate', pg.order_date,
        'total', pg.invoice_value::text,
        'currency', pg.currency,
        'email', pg.email,
        'dispatched', coalesce((app.order_fulfillment(pg.tenant_id, pg.id) ->> 'dispatched')::boolean, false),
        'received', coalesce((app.order_fulfillment(pg.tenant_id, pg.id) ->> 'received')::boolean, false)
      ) ORDER BY pg.created_at DESC), '[]'::jsonb)
      FROM (SELECT * FROM filtered ORDER BY created_at DESC LIMIT row_limit OFFSET row_offset) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_invoice_prefill(
  p_tenant_id uuid,
  p_order_code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  q app.quotations%ROWTYPE;
  ld app.leads%ROWTYPE;
  fulfillment jsonb;
BEGIN
  IF p_tenant_id IS NULL OR p_order_code IS NULL THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO o FROM app.order_trackings WHERE tenant_id = p_tenant_id AND order_code = p_order_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  fulfillment := app.order_fulfillment(p_tenant_id, o.id);
  SELECT * INTO q FROM app.quotations WHERE tenant_id = p_tenant_id AND id = o.quotation_id;
  SELECT * INTO ld FROM app.leads WHERE tenant_id = p_tenant_id AND id = o.lead_id;
  RETURN jsonb_build_object(
    'order', jsonb_build_object(
      'code', o.order_code,
      'quotationCode', o.quotation_code,
      'customerName', o.customer_name,
      'email', o.email,
      'orderDate', o.order_date,
      'total', o.invoice_value::text,
      'currency', o.currency,
      'existingInvoice', nullif(o.invoice_code, ''),
      'dispatched', coalesce((fulfillment ->> 'dispatched')::boolean, false),
      'received', coalesce((fulfillment ->> 'received')::boolean, false)
    ),
    'lead', jsonb_build_object('code', ld.lead_code, 'name', btrim(ld.first_name || ' ' || ld.last_name), 'email', ld.email),
    'quotation', CASE WHEN q.id IS NULL THEN NULL ELSE jsonb_build_object(
      'code', q.quotation_code, 'subtotal', q.subtotal::text, 'taxAmount', q.tax_amount::text,
      'total', q.total::text, 'currency', q.currency, 'details', q.details
    ) END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_invoice_generate(
  p_tenant_id uuid,
  p_order_code text,
  p_owner_ref text,
  p_owner_name text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  created app.tax_invoices%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_order_code IS NULL THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO o FROM app.order_trackings WHERE tenant_id = p_tenant_id AND order_code = p_order_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  created := app.generate_order_invoice(p_tenant_id, o.id, p_owner_ref, p_owner_name, p_timezone);
  RETURN app.order_tracking_json(p_tenant_id, o.id, true, app.order_today(p_timezone))
    || jsonb_build_object('generatedInvoice', created.invoice_code, 'customerEmail', o.email);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_order_invoice_mark_sent(
  p_tenant_id uuid,
  p_order_code text,
  p_actor text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_order_code IS NULL THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO o FROM app.order_trackings WHERE tenant_id = p_tenant_id AND order_code = p_order_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF o.tax_invoice_id IS NULL THEN
    RAISE EXCEPTION 'invoice_missing' USING ERRCODE = '23514';
  END IF;
  UPDATE app.order_trackings
  SET invoice_send_status = 'Marked sent', invoice_sent_at = now(), updated_at = now()
  WHERE id = o.id;
  INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
  VALUES (p_tenant_id, o.id, 'Invoice marked sent', o.invoice_send_status, 'Marked sent', btrim(p_actor));
  RETURN app.order_tracking_json(p_tenant_id, o.id, true, app.order_today(p_timezone));
END;
$$;

REVOKE ALL ON FUNCTION app.order_stage_role(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.order_fulfillment(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.order_quotation_defaults(app.quotations, app.leads) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.order_invoice_settings_json(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.generate_order_invoice(uuid, uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_eligible_quotations(uuid, jsonb, integer, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_prefill_quotation(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_invoice_settings_get(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_invoice_settings_save(uuid, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_invoice_eligible(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_invoice_prefill(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_invoice_generate(uuid, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_invoice_mark_sent(uuid, text, text, text) FROM PUBLIC;

DO $$
DECLARE
  signature text;
  signatures text[] := ARRAY[
    'public.tenant_order_tracking_eligible_quotations(uuid, jsonb, integer, integer, text)',
    'public.tenant_order_tracking_prefill_quotation(uuid, text, text)',
    'public.tenant_order_tracking_create(uuid, text, text, jsonb, text)',
    'public.tenant_order_tracking_stage_update(uuid, text, text, jsonb, text, text)',
    'public.tenant_order_invoice_settings_get(uuid)',
    'public.tenant_order_invoice_settings_save(uuid, boolean, text)',
    'public.tenant_order_invoice_eligible(uuid, jsonb, integer, integer)',
    'public.tenant_order_invoice_prefill(uuid, text)',
    'public.tenant_order_invoice_generate(uuid, text, text, text, text)',
    'public.tenant_order_invoice_mark_sent(uuid, text, text, text)'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.order_invoice_settings FROM anon';
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.order_invoice_settings FROM authenticated';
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
