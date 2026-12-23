-- Quotations require a lead. A proforma invoice requires that lead and its quotation.
-- The Yes/No answer to "create a proforma?" is written to the tenant audit log.
-- Scope: quotation and proforma create rules, NOT VALID checks for new rows, and
-- public.tenant_quotation_proforma_decision.
-- Design notes:
--   * New quotations must name an existing, non-deleted lead. Historical quotations without a lead stay.
--   * New proforma invoices must name a lead and a quotation that belongs to that lead. Historical
--     proforma invoices without those links stay.
--   * The decision RPC records Yes or No against the quotation code. It does not create a proforma.
-- Rollback: restore tenant_quotation_create from 0033 and tenant_proforma_create from 0034, drop
--   tenant_quotation_proforma_decision and the two CHECK constraints. Audit rows already written stay.
-- Deployment: not applied. Remote execution requires explicit authorization.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quotations_lead_required_for_new'
  ) THEN
    ALTER TABLE app.quotations
      ADD CONSTRAINT quotations_lead_required_for_new CHECK (lead_id IS NOT NULL) NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'proforma_lead_quotation_required_for_new'
  ) THEN
    ALTER TABLE app.proforma_invoices
      ADD CONSTRAINT proforma_lead_quotation_required_for_new
      CHECK (lead_id IS NOT NULL AND quotation_id IS NOT NULL) NOT VALID;
  END IF;
END $$;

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

  IF lead_code_text IS NULL THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
  END IF;
  SELECT * INTO lead_row
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
  IF NOT FOUND THEN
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
    lead_row.id,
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
  next_number bigint;
  created app.proforma_invoices%ROWTYPE;
  lead_code_text text := nullif(p_proforma ->> 'leadCode', '');
  quotation_code_text text := nullif(p_proforma ->> 'quotationCode', '');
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

  IF lead_code_text IS NULL THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
  END IF;
  IF quotation_code_text IS NULL THEN
    RAISE EXCEPTION 'invalid_quotation' USING ERRCODE = '23503';
  END IF;

  SELECT * INTO lead_row
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.lead_code = lead_code_text AND l.deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '23503';
  END IF;

  SELECT * INTO quote_row
  FROM app.quotations AS q
  WHERE q.tenant_id = p_tenant_id AND q.quotation_code = quotation_code_text;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_quotation' USING ERRCODE = '23503';
  END IF;
  IF quote_row.status = 'Rejected' THEN
    RAISE EXCEPTION 'quotation_rejected' USING ERRCODE = '23514';
  END IF;
  IF quote_row.lead_id IS NULL THEN
    RAISE EXCEPTION 'quotation_lead_required' USING ERRCODE = '23514';
  END IF;
  IF quote_row.lead_id <> lead_row.id THEN
    RAISE EXCEPTION 'lead_mismatch' USING ERRCODE = '23514';
  END IF;

  customer := nullif(btrim(coalesce(p_proforma ->> 'customerName', '')), '');
  IF customer IS NULL THEN
    customer := coalesce(
      nullif(btrim(quote_row.customer_name), ''),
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
    lead_row.id,
    quote_row.id,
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
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name,
      'linked_quotation_code', quotation_code_text
    ),
    true
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_quotation_proforma_decision(
  p_tenant_id uuid,
  p_code text,
  p_decision text,
  p_actor text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  quote_row app.quotations%ROWTYPE;
  lead_code_text text;
  decision text := lower(btrim(coalesce(p_decision, '')));
  actor_name text := left(btrim(coalesce(p_actor, '')), 160);
  event_id uuid;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR decision NOT IN ('yes', 'no') THEN
    RAISE EXCEPTION 'invalid_decision' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF actor_name IS NULL OR actor_name = '' THEN
    actor_name := 'Workspace user';
  END IF;

  SELECT * INTO quote_row
  FROM app.quotations AS q
  WHERE q.tenant_id = p_tenant_id AND q.quotation_code = p_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT l.lead_code INTO lead_code_text
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.id = quote_row.lead_id;

  event_id := platform.record_audit_event(
    p_tenant_id,
    actor_name,
    'Proforma decision',
    quote_row.quotation_code,
    CASE WHEN decision = 'yes' THEN 'Yes' ELSE 'No' END
  );
  IF event_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object(
    'quotationCode', quote_row.quotation_code,
    'leadCode', lead_code_text,
    'decision', CASE WHEN decision = 'yes' THEN 'Yes' ELSE 'No' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_quotation_proforma_decision(uuid, text, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_proforma_decision(uuid, text, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_proforma_decision(uuid, text, text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_create(uuid, text, text, jsonb, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_proforma_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_proforma_decision(uuid, text, text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
