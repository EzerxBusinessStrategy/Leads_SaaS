-- A new sales outreach must name an existing lead. Recipient details are filled from that lead in the form.
-- Scope: sales_outreach create/update rules and a NOT VALID check for new rows.
-- Design notes:
--   * Create and update refuse a missing or unknown lead. Historical outreach without a lead stay readable.
--   * Sent records remain locked. The check is NOT VALID so existing unlinked rows are not rewritten.
-- Rollback: restore tenant_outreach_create and tenant_outreach_update from 0035, then drop the check.
-- Deployment: not applied. Remote execution requires explicit authorization.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sales_outreach_lead_required_for_new'
  ) THEN
    ALTER TABLE app.sales_outreach
      ADD CONSTRAINT sales_outreach_lead_required_for_new CHECK (lead_id IS NOT NULL) NOT VALID;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.tenant_outreach_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_outreach jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  lead_row app.leads%ROWTYPE;
  next_number bigint;
  created app.sales_outreach%ROWTYPE;
  lead_code_text text := nullif(p_outreach ->> 'leadCode', '');
  new_status text := coalesce(nullif(p_outreach ->> 'status', ''), 'Draft');
BEGIN
  IF p_tenant_id IS NULL OR p_outreach IS NULL OR jsonb_typeof(p_outreach) <> 'object' THEN
    RAISE EXCEPTION 'invalid_outreach' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF new_status NOT IN ('Draft', 'Email draft opened') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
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

  PERFORM pg_advisory_xact_lock(hashtextextended('app.sales_outreach:' || p_tenant_id::text, 0));
  SELECT coalesce(max(outreach_number), 0) + 1 INTO next_number
  FROM app.sales_outreach WHERE tenant_id = p_tenant_id;

  INSERT INTO app.sales_outreach (
    tenant_id, outreach_number, lead_id, outreach_date, subject, salutation, recipient_name, organization,
    email, mobile, contact_person, message, signature, section_heading, price_label, price_suffix, currency,
    amount, includes_heading, includes_items, internal_notes, documents, status, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id,
    next_number,
    lead_row.id,
    (p_outreach ->> 'date')::date,
    coalesce(p_outreach ->> 'subject', ''),
    coalesce(p_outreach ->> 'salutation', ''),
    coalesce(p_outreach ->> 'recipientName', ''),
    coalesce(p_outreach ->> 'organization', ''),
    coalesce(p_outreach ->> 'email', ''),
    coalesce(p_outreach ->> 'mobile', ''),
    coalesce(p_outreach ->> 'contactPerson', ''),
    coalesce(p_outreach ->> 'message', ''),
    coalesce(p_outreach ->> 'signature', ''),
    coalesce(p_outreach ->> 'sectionHeading', ''),
    coalesce(p_outreach ->> 'priceLabel', ''),
    coalesce(p_outreach ->> 'priceSuffix', ''),
    coalesce(nullif(p_outreach ->> 'currency', ''), 'INR'),
    nullif(p_outreach ->> 'amount', '')::numeric,
    coalesce(p_outreach ->> 'includesHeading', ''),
    coalesce(p_outreach ->> 'includesItems', ''),
    coalesce(p_outreach ->> 'internalNotes', ''),
    coalesce(p_outreach -> 'documents', '[]'::jsonb),
    new_status,
    p_owner_ref,
    p_owner_name
  )
  RETURNING * INTO created;

  RETURN app.outreach_json(
    to_jsonb(created) || jsonb_build_object(
      'lead_code', lead_code_text,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_outreach_update(
  p_tenant_id uuid,
  p_code text,
  p_outreach jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  existing app.sales_outreach%ROWTYPE;
  updated app.sales_outreach%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  lead_code_text text := nullif(p_outreach ->> 'leadCode', '');
  new_status text;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_outreach IS NULL OR jsonb_typeof(p_outreach) <> 'object' THEN
    RAISE EXCEPTION 'invalid_outreach' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO existing
  FROM app.sales_outreach AS o
  WHERE o.tenant_id = p_tenant_id AND o.outreach_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF existing.status = 'Sent' THEN
    RAISE EXCEPTION 'outreach_locked' USING ERRCODE = '23514';
  END IF;

  new_status := coalesce(nullif(p_outreach ->> 'status', ''), existing.status);
  IF new_status NOT IN ('Draft', 'Email draft opened')
     OR (existing.status = 'Email draft opened' AND new_status = 'Draft') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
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

  UPDATE app.sales_outreach SET
    lead_id = lead_row.id,
    outreach_date = (p_outreach ->> 'date')::date,
    subject = coalesce(p_outreach ->> 'subject', ''),
    salutation = coalesce(p_outreach ->> 'salutation', ''),
    recipient_name = coalesce(p_outreach ->> 'recipientName', ''),
    organization = coalesce(p_outreach ->> 'organization', ''),
    email = coalesce(p_outreach ->> 'email', ''),
    mobile = coalesce(p_outreach ->> 'mobile', ''),
    contact_person = coalesce(p_outreach ->> 'contactPerson', ''),
    message = coalesce(p_outreach ->> 'message', ''),
    signature = coalesce(p_outreach ->> 'signature', ''),
    section_heading = coalesce(p_outreach ->> 'sectionHeading', ''),
    price_label = coalesce(p_outreach ->> 'priceLabel', ''),
    price_suffix = coalesce(p_outreach ->> 'priceSuffix', ''),
    currency = coalesce(nullif(p_outreach ->> 'currency', ''), 'INR'),
    amount = nullif(p_outreach ->> 'amount', '')::numeric,
    includes_heading = coalesce(p_outreach ->> 'includesHeading', ''),
    includes_items = coalesce(p_outreach ->> 'includesItems', ''),
    internal_notes = coalesce(p_outreach ->> 'internalNotes', ''),
    documents = coalesce(p_outreach -> 'documents', '[]'::jsonb),
    status = new_status,
    updated_at = now()
  WHERE id = existing.id
  RETURNING * INTO updated;

  RETURN app.outreach_json(
    to_jsonb(updated) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_outreach_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_outreach_update(uuid, text, jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_outreach_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_outreach_update(uuid, text, jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_outreach_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_outreach_update(uuid, text, jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_outreach_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_outreach_update(uuid, text, jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
