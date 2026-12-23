-- Lead journey: add delivery challans to the journey timeline.
-- Scope: replaces public.tenant_lead_journey (same signature, same grants) so the journey also returns the lead's
-- delivery challans as 'challan' events and a 'challans' count. No tables, columns or policies change; the
-- app.journey_facts helper from 0037 is reused.
-- Design notes:
--   * Challans are gated by the same 'operations' flag as e-invoices and e-way bills (the challan API uses the
--     operations module); when excluded their section is empty and the count is 0.
--   * A challan event carries its status (Created or Cancelled), date, a goods summary, dispatch details and the
--     cancel reason, and references the tax invoice it was dispatched against. Challans have no amount.
--   * At most 200 challans are returned; the count covers all of them and "truncated" accounts for it.
--   * The archive marker sorts after challans (order 10); orders are still not part of the journey.
--   * Returns NULL when the lead does not exist in the tenant or has been deleted, as before.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-22 after a rolled-back dry run (16 checks passed); ledger entry recorded.

CREATE OR REPLACE FUNCTION public.tenant_lead_journey(
  p_tenant_id uuid,
  p_lead_code text,
  p_timezone text,
  p_include_documents boolean,
  p_include_operations boolean,
  p_include_payments boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  per_kind constant integer := 200;
  lead_row app.leads%ROWTYPE;
  tz text := 'UTC';
  today date;
  c_outreach integer := 0;
  c_quotations integer := 0;
  c_proformas integer := 0;
  c_invoices integer := 0;
  c_issued integer := 0;
  c_payments integer := 0;
  c_e_invoices integer := 0;
  c_e_waybills integer := 0;
  c_challans integer := 0;
  money_summary jsonb := 'null'::jsonb;
  events jsonb;
BEGIN
  IF p_tenant_id IS NULL OR p_lead_code IS NULL THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO lead_row
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.lead_code = p_lead_code AND l.deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF p_timezone IS NOT NULL AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN
    tz := p_timezone;
  END IF;
  today := (now() AT TIME ZONE tz)::date;

  IF p_include_documents THEN
    SELECT count(*) INTO c_outreach FROM app.sales_outreach AS o
    WHERE o.tenant_id = p_tenant_id AND o.lead_id = lead_row.id;
    SELECT count(*) INTO c_quotations FROM app.quotations AS q
    WHERE q.tenant_id = p_tenant_id AND q.lead_id = lead_row.id;
    SELECT count(*) INTO c_proformas FROM app.proforma_invoices AS pi
    WHERE pi.tenant_id = p_tenant_id AND pi.lead_id = lead_row.id;
    SELECT count(*), count(*) FILTER (WHERE ti.status = 'Issued') INTO c_invoices, c_issued
    FROM app.tax_invoices AS ti
    WHERE ti.tenant_id = p_tenant_id AND ti.lead_id = lead_row.id;

    SELECT jsonb_build_object(
      'currency', CASE WHEN count(DISTINCT t.currency) = 1 THEN min(t.currency) END,
      'invoiced', coalesce(sum(t.total), 0)::text,
      'received', coalesce(sum(least(t.paid, t.total)), 0)::text,
      'outstanding', coalesce(sum(greatest(t.total - t.paid, 0)), 0)::text,
      'overdue', coalesce(
        sum(CASE WHEN t.paid < t.total AND t.due_date IS NOT NULL AND t.due_date < today THEN t.total - t.paid END),
        0
      )::text,
      'overdueCount', count(*) FILTER (WHERE t.paid < t.total AND t.due_date IS NOT NULL AND t.due_date < today)
    )
    INTO money_summary
    FROM (
      SELECT
        ti.total,
        ti.currency,
        ti.due_date,
        coalesce((
          SELECT sum(p.amount) FROM app.payments AS p
          WHERE p.tenant_id = ti.tenant_id AND p.tax_invoice_id = ti.id AND p.status = 'Received'
        ), 0) AS paid
      FROM app.tax_invoices AS ti
      WHERE ti.tenant_id = p_tenant_id AND ti.lead_id = lead_row.id AND ti.status = 'Issued'
    ) AS t;
  END IF;

  IF p_include_payments THEN
    SELECT count(*) INTO c_payments FROM app.payments AS p
    WHERE p.tenant_id = p_tenant_id
      AND (p.lead_id = lead_row.id OR EXISTS (
        SELECT 1 FROM app.tax_invoices AS ti
        WHERE ti.tenant_id = p.tenant_id AND ti.id = p.tax_invoice_id AND ti.lead_id = lead_row.id
      ));
  END IF;

  IF p_include_operations THEN
    SELECT count(*) INTO c_e_invoices FROM app.e_invoices AS e
    WHERE e.tenant_id = p_tenant_id AND e.lead_id = lead_row.id;
    SELECT count(*) INTO c_e_waybills FROM app.e_waybills AS e
    WHERE e.tenant_id = p_tenant_id AND e.lead_id = lead_row.id;
    SELECT count(*) INTO c_challans FROM app.delivery_challans AS dc
    WHERE dc.tenant_id = p_tenant_id AND dc.lead_id = lead_row.id;
  END IF;

  SELECT coalesce(jsonb_agg(r.payload ORDER BY r.occurred_at, r.ord, r.code), '[]'::jsonb)
  INTO events
  FROM (
    SELECT
      1 AS ord,
      lead_row.lead_code AS code,
      lead_row.created_at AS occurred_at,
      jsonb_build_object(
        'kind', 'lead',
        'code', lead_row.lead_code,
        'title', coalesce(nullif(btrim(lead_row.first_name || ' ' || lead_row.last_name), ''), lead_row.organization),
        'status', lead_row.status,
        'at', lead_row.created_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', lead_row.owner_name,
        'facts', app.journey_facts(
          'Source', lead_row.origin,
          'Organization', lead_row.organization,
          'Request', lead_row.request_for,
          'Purpose', lead_row.purpose
        ),
        'refs', '[]'::jsonb,
        'payment', NULL
      ) AS payload
    UNION ALL
    SELECT
      10,
      lead_row.lead_code,
      lead_row.journey_archived_at,
      jsonb_build_object(
        'kind', 'archive',
        'code', lead_row.lead_code,
        'title', 'Journey archived',
        'status', 'Archived',
        'at', lead_row.journey_archived_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', '',
        'facts', '[]'::jsonb,
        'refs', '[]'::jsonb,
        'payment', NULL
      )
    WHERE lead_row.journey_archived_at IS NOT NULL
    UNION ALL
    SELECT
      2,
      o.outreach_code,
      o.created_at,
      jsonb_build_object(
        'kind', 'outreach',
        'code', o.outreach_code,
        'title', coalesce(nullif(btrim(o.subject), ''), o.recipient_name),
        'status', o.status,
        'at', o.created_at,
        'amount', o.amount::text,
        'currency', CASE WHEN o.amount IS NULL THEN NULL ELSE o.currency END,
        'ownerName', o.owner_name,
        'facts', app.journey_facts(
          'Recipient', o.recipient_name,
          'Email', o.email,
          'Outreach date', o.outreach_date::text
        ),
        'refs', '[]'::jsonb,
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.sales_outreach AS so
      WHERE so.tenant_id = p_tenant_id AND so.lead_id = lead_row.id AND p_include_documents
      ORDER BY so.created_at DESC LIMIT per_kind
    ) AS o
    UNION ALL
    SELECT
      3,
      q.quotation_code,
      q.created_at,
      jsonb_build_object(
        'kind', 'quotation',
        'code', q.quotation_code,
        'title', coalesce(nullif(btrim(q.subject), ''), q.customer_name),
        'status', CASE WHEN q.status IN ('Draft', 'Sent') AND q.expiry_date < today THEN 'Expired' ELSE q.status END,
        'at', q.created_at,
        'amount', q.total::text,
        'currency', CASE WHEN q.total IS NULL THEN NULL ELSE q.currency END,
        'ownerName', q.owner_name,
        'facts', app.journey_facts(
          'Customer', q.customer_name,
          'Document type', q.document_type,
          'Quotation date', q.quotation_date::text,
          'Valid until', q.expiry_date::text
        ),
        'refs', '[]'::jsonb,
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.quotations AS qq
      WHERE qq.tenant_id = p_tenant_id AND qq.lead_id = lead_row.id AND p_include_documents
      ORDER BY qq.created_at DESC LIMIT per_kind
    ) AS q
    UNION ALL
    SELECT
      4,
      pi.proforma_code,
      pi.created_at,
      jsonb_build_object(
        'kind', 'proforma',
        'code', pi.proforma_code,
        'title', coalesce(nullif(btrim(pi.subject), ''), pi.customer_name),
        'status', pi.status,
        'at', pi.created_at,
        'amount', pi.total::text,
        'currency', CASE WHEN pi.total IS NULL THEN NULL ELSE pi.currency END,
        'ownerName', pi.owner_name,
        'facts', app.journey_facts(
          'Customer', pi.customer_name,
          'Document type', pi.document_type,
          'Proforma date', pi.proforma_date::text
        ),
        'refs', CASE
          WHEN pi.quotation_code IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(jsonb_build_object('kind', 'quotation', 'code', pi.quotation_code))
        END,
        'payment', NULL
      )
    FROM (
      SELECT pp.*, qt.quotation_code
      FROM app.proforma_invoices AS pp
      LEFT JOIN app.quotations AS qt ON qt.tenant_id = pp.tenant_id AND qt.id = pp.quotation_id
      WHERE pp.tenant_id = p_tenant_id AND pp.lead_id = lead_row.id AND p_include_documents
      ORDER BY pp.created_at DESC LIMIT per_kind
    ) AS pi
    UNION ALL
    SELECT
      5,
      t.invoice_code,
      t.created_at,
      jsonb_build_object(
        'kind', 'tax_invoice',
        'code', t.invoice_code,
        'title', t.customer_name,
        'status', t.status,
        'at', t.created_at,
        'amount', t.total::text,
        'currency', t.currency,
        'ownerName', t.owner_name,
        'facts', app.journey_facts(
          'Invoice date', t.invoice_date::text,
          'Due date', t.due_date::text,
          'Subtotal', t.subtotal::text,
          'Tax', t.tax_amount::text
        ),
        'refs', '[]'::jsonb,
        'payment', CASE WHEN t.status = 'Issued' THEN app.invoice_payment_json(t.total, t.paid, t.due_date, today) END
      )
    FROM (
      SELECT
        ti.*,
        coalesce((
          SELECT sum(p.amount) FROM app.payments AS p
          WHERE p.tenant_id = ti.tenant_id AND p.tax_invoice_id = ti.id AND p.status = 'Received'
        ), 0) AS paid
      FROM app.tax_invoices AS ti
      WHERE ti.tenant_id = p_tenant_id AND ti.lead_id = lead_row.id AND p_include_documents
      ORDER BY ti.created_at DESC LIMIT per_kind
    ) AS t
    UNION ALL
    SELECT
      6,
      'PAY-' || lpad(py.payment_number::text, 6, '0'),
      py.created_at,
      jsonb_build_object(
        'kind', 'payment',
        'code', 'PAY-' || lpad(py.payment_number::text, 6, '0'),
        'title', py.name,
        'status', py.status,
        'at', py.created_at,
        'amount', py.amount::text,
        'currency', py.invoice_currency,
        'ownerName', py.owner_name,
        'facts', app.journey_facts('Detail', py.detail),
        'refs', CASE
          WHEN py.invoice_code IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', py.invoice_code))
        END,
        'payment', NULL
      )
    FROM (
      SELECT pm.*, ti.invoice_code, ti.currency AS invoice_currency
      FROM app.payments AS pm
      LEFT JOIN app.tax_invoices AS ti ON ti.tenant_id = pm.tenant_id AND ti.id = pm.tax_invoice_id
      WHERE pm.tenant_id = p_tenant_id
        AND p_include_payments
        AND (pm.lead_id = lead_row.id OR ti.lead_id = lead_row.id)
      ORDER BY pm.created_at DESC LIMIT per_kind
    ) AS py
    UNION ALL
    SELECT
      7,
      e.e_invoice_code,
      e.created_at,
      jsonb_build_object(
        'kind', 'e_invoice',
        'code', e.e_invoice_code,
        'title', e.customer_name,
        'status', e.status,
        'at', e.created_at,
        'amount', e.total::text,
        'currency', e.currency,
        'ownerName', e.owner_name,
        'facts', app.journey_facts(
          'IRN', e.irn,
          'Acknowledgement', e.ack_number,
          'Acknowledgement date', e.ack_date::text,
          'Cancelled', CASE WHEN e.status = 'Cancelled' THEN e.cancel_reason END
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', e.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.e_invoices AS ei
      WHERE ei.tenant_id = p_tenant_id AND ei.lead_id = lead_row.id AND p_include_operations
      ORDER BY ei.created_at DESC LIMIT per_kind
    ) AS e
    UNION ALL
    SELECT
      8,
      w.e_waybill_code,
      w.created_at,
      jsonb_build_object(
        'kind', 'e_waybill',
        'code', w.e_waybill_code,
        'title', w.customer_name,
        'status', CASE
          WHEN w.status = 'Cancelled' THEN 'Cancelled'
          WHEN w.valid_until IS NOT NULL AND w.valid_until < today THEN 'Expired'
          ELSE 'Active'
        END,
        'at', w.created_at,
        'amount', w.total::text,
        'currency', w.currency,
        'ownerName', w.owner_name,
        'facts', app.journey_facts(
          'E-way bill no.', w.ewb_number,
          'E-way bill date', w.ewb_date::text,
          'Valid until', w.valid_until::text,
          'Transport', w.transport_mode,
          'Vehicle', w.vehicle_number,
          'Transporter', w.transporter_name,
          'Route', nullif(btrim(coalesce(w.from_place, '') || ' to ' || coalesce(w.to_place, '')), 'to'),
          'Cancelled', CASE WHEN w.status = 'Cancelled' THEN w.cancel_reason END
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', w.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.e_waybills AS ew
      WHERE ew.tenant_id = p_tenant_id AND ew.lead_id = lead_row.id AND p_include_operations
      ORDER BY ew.created_at DESC LIMIT per_kind
    ) AS w
    UNION ALL
    SELECT
      9,
      c.challan_code,
      c.created_at,
      jsonb_build_object(
        'kind', 'challan',
        'code', c.challan_code,
        'title', c.customer_name,
        'status', c.status,
        'at', c.created_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', c.owner_name,
        'facts', app.journey_facts(
          'Challan date', c.challan_date::text,
          'Goods', c.goods,
          'Dispatched through', c.dispatched_through,
          'Destination', c.destination,
          'Tracking number', c.tracking_number,
          'Cancelled', CASE WHEN c.status = 'Cancelled' THEN c.cancel_reason END
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', c.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT
        dc.*,
        (
          SELECT string_agg(left(btrim(coalesce(item ->> 'name', '')), 80) || ' x ' || coalesce(item ->> 'quantity', ''), ', ')
          FROM jsonb_array_elements(dc.items) AS item
        ) AS goods
      FROM app.delivery_challans AS dc
      WHERE dc.tenant_id = p_tenant_id AND dc.lead_id = lead_row.id AND p_include_operations
      ORDER BY dc.created_at DESC LIMIT per_kind
    ) AS c
  ) AS r;

  RETURN jsonb_build_object(
    'lead', app.lead_json(to_jsonb(lead_row)),
    'today', today,
    'generatedAt', now(),
    'access', jsonb_build_object(
      'documents', coalesce(p_include_documents, false),
      'operations', coalesce(p_include_operations, false),
      'payments', coalesce(p_include_payments, false)
    ),
    'counts', jsonb_build_object(
      'outreach', c_outreach,
      'quotations', c_quotations,
      'proformas', c_proformas,
      'taxInvoices', c_invoices,
      'issuedTaxInvoices', c_issued,
      'payments', c_payments,
      'eInvoices', c_e_invoices,
      'eWaybills', c_e_waybills,
      'challans', c_challans
    ),
    'money', money_summary,
    'truncated', greatest(c_outreach, c_quotations, c_proformas, c_invoices, c_payments, c_e_invoices, c_e_waybills, c_challans) > per_kind,
    'events', events
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_lead_journey(uuid, text, text, boolean, boolean, boolean) FROM PUBLIC;

DO $$
DECLARE
  signature constant text := 'public.tenant_lead_journey(uuid, text, text, boolean, boolean, boolean)';
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION ' || signature || ' TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';