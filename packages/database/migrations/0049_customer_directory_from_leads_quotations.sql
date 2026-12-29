-- Customer directory reads live leads and accepted quotation items.
-- Accounts list every non-deleted lead created in the company, plus any extra customer_accounts rows.
-- Contacts list the person on each of those leads, plus extra customer_contacts rows.
-- Products & services keep stored catalog_items and add each item from an Accepted quotation.
-- Accepting a quotation writes those items into app.catalog_items in the same transaction.
-- Existing Accepted quotations are backfilled once.
-- Rollback: restore tenant_customers_list and tenant_quotation_set_status from 0047 and 0033.
--   Catalog rows created from quotations stay unless deleted separately.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE OR REPLACE FUNCTION app.quotation_detail_field(p_details jsonb, p_label text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(btrim(field ->> 'value'), '')
  FROM jsonb_array_elements(coalesce(p_details, '[]'::jsonb)) AS section
  CROSS JOIN jsonb_array_elements(coalesce(section -> 'fields', '[]'::jsonb)) AS field
  WHERE field ->> 'label' = p_label
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION app.catalog_kind_from_item(p_name text, p_description text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(coalesce(p_name, '') || ' ' || coalesce(p_description, '')) LIKE '%service%' THEN 'Service'
    ELSE 'Product'
  END;
$$;

CREATE OR REPLACE FUNCTION app.money_or_zero(p_value text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_value IS NULL OR btrim(p_value) = '' THEN 0::numeric(14, 2)
    WHEN btrim(p_value) ~ '^[0-9]+(\.[0-9]+)?$' THEN round(btrim(p_value)::numeric, 2)::numeric(14, 2)
    ELSE 0::numeric(14, 2)
  END;
$$;

CREATE OR REPLACE FUNCTION app.sync_catalog_from_quotation(p_tenant_id uuid, p_quote app.quotations)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  item_no integer;
  item_name text;
  item_description text;
  item_sku text;
  item_rate text;
  item_amount text;
  next_number bigint;
  existing_id uuid;
BEGIN
  IF p_quote.status <> 'Accepted' THEN
    RETURN;
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  PERFORM pg_advisory_xact_lock(hashtextextended('app.catalog_items:' || p_tenant_id::text, 0));

  FOR item_no IN 1..40 LOOP
    item_name := app.quotation_detail_field(p_quote.details, 'Item ' || item_no || ': Item name');
    IF item_name IS NULL THEN
      CONTINUE;
    END IF;
    item_description := coalesce(
      app.quotation_detail_field(p_quote.details, 'Item ' || item_no || ': Description'),
      'From ' || p_quote.quotation_code
    );
    item_sku := left(coalesce(app.quotation_detail_field(p_quote.details, 'Item ' || item_no || ': HSN code'), ''), 40);
    item_rate := app.quotation_detail_field(p_quote.details, 'Item ' || item_no || ': Rate');
    item_amount := app.quotation_detail_field(p_quote.details, 'Item ' || item_no || ': Amount');

    SELECT i.id INTO existing_id
    FROM app.catalog_items AS i
    WHERE i.tenant_id = p_tenant_id
      AND lower(btrim(i.name)) = lower(btrim(item_name))
    LIMIT 1;

    IF existing_id IS NOT NULL THEN
      UPDATE app.catalog_items
      SET
        kind = app.catalog_kind_from_item(item_name, item_description),
        sku = CASE WHEN item_sku = '' THEN sku ELSE item_sku END,
        unit_price = app.money_or_zero(coalesce(item_rate, item_amount)),
        currency = p_quote.currency,
        description = left(item_description, 2000),
        status = 'Active',
        updated_at = now()
      WHERE id = existing_id;
    ELSE
      SELECT coalesce(max(item_number), 0) + 1 INTO next_number
      FROM app.catalog_items WHERE tenant_id = p_tenant_id;
      INSERT INTO app.catalog_items (
        tenant_id, item_number, name, kind, sku, unit_price, currency, status, description,
        owner_ref, owner_name
      ) VALUES (
        p_tenant_id,
        next_number,
        left(item_name, 160),
        app.catalog_kind_from_item(item_name, item_description),
        item_sku,
        app.money_or_zero(coalesce(item_rate, item_amount)),
        p_quote.currency,
        'Active',
        left(item_description, 2000),
        CASE WHEN btrim(p_quote.owner_ref) = '' THEN 'quotation' ELSE left(p_quote.owner_ref, 254) END,
        CASE WHEN btrim(p_quote.owner_name) = '' THEN 'Quotation' ELSE left(p_quote.owner_name, 100) END
      );
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION app.lead_account_json(p_lead app.leads)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', p_lead.lead_code,
    'name', coalesce(
      nullif(btrim(p_lead.organization), ''),
      nullif(btrim(p_lead.first_name || ' ' || p_lead.last_name), ''),
      p_lead.lead_code
    ),
    'industry', left(coalesce(nullif(btrim(p_lead.purpose), ''), nullif(btrim(p_lead.request_for), ''), ''), 80),
    'email', p_lead.email,
    'phone', p_lead.phone,
    'address', left(p_lead.address, 240),
    'countryIso', p_lead.country_iso,
    'status', p_lead.status,
    'notes', left(btrim(concat_ws(' · ', nullif(btrim(p_lead.purpose), ''), nullif(btrim(p_lead.request_for), ''))), 2000),
    'ownerRef', p_lead.owner_ref,
    'ownerName', p_lead.owner_name,
    'createdAt', to_jsonb(p_lead) ->> 'created_at',
    'updatedAt', to_jsonb(p_lead) ->> 'updated_at',
    'source', 'lead',
    'lead', app.lead_json(to_jsonb(p_lead))
  );
$$;

CREATE OR REPLACE FUNCTION app.lead_contact_json(p_lead app.leads)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'code', 'LC-' || lpad(p_lead.lead_number::text, 6, '0'),
    'accountCode', p_lead.lead_code,
    'accountName', coalesce(
      nullif(btrim(p_lead.organization), ''),
      nullif(btrim(p_lead.first_name || ' ' || p_lead.last_name), ''),
      p_lead.lead_code
    ),
    'firstName', CASE
      WHEN btrim(p_lead.first_name) <> '' THEN p_lead.first_name
      ELSE coalesce(nullif(btrim(p_lead.organization), ''), 'Contact')
    END,
    'lastName', p_lead.last_name,
    'email', p_lead.email,
    'phone', p_lead.phone,
    'title', left(coalesce(nullif(btrim(p_lead.purpose), ''), nullif(btrim(p_lead.request_for), ''), ''), 80),
    'status', 'Active',
    'ownerRef', p_lead.owner_ref,
    'ownerName', p_lead.owner_name,
    'createdAt', to_jsonb(p_lead) ->> 'created_at',
    'updatedAt', to_jsonb(p_lead) ->> 'updated_at',
    'source', 'lead',
    'lead', app.lead_json(to_jsonb(p_lead))
  );
$$;

CREATE OR REPLACE FUNCTION public.tenant_customers_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  RETURN jsonb_build_object(
    'accounts', coalesce((
      SELECT jsonb_agg(account_row ORDER BY sort_at DESC)
      FROM (
        SELECT app.lead_account_json(l) AS account_row, l.updated_at AS sort_at
        FROM app.leads AS l
        WHERE l.tenant_id = p_tenant_id AND l.deleted_at IS NULL
        UNION ALL
        SELECT app.customer_account_json(to_jsonb(a)), a.updated_at
        FROM app.customer_accounts AS a
        WHERE a.tenant_id = p_tenant_id
      ) AS accounts
    ), '[]'::jsonb),
    'contacts', coalesce((
      SELECT jsonb_agg(contact_row ORDER BY sort_at DESC)
      FROM (
        SELECT app.lead_contact_json(l) AS contact_row, l.updated_at AS sort_at
        FROM app.leads AS l
        WHERE l.tenant_id = p_tenant_id AND l.deleted_at IS NULL
        UNION ALL
        SELECT app.customer_contact_json(to_jsonb(c), acc.account_code, acc.name), c.updated_at
        FROM app.customer_contacts AS c
        LEFT JOIN app.customer_accounts AS acc
          ON acc.tenant_id = c.tenant_id AND acc.id = c.account_id
        WHERE c.tenant_id = p_tenant_id
      ) AS contacts
    ), '[]'::jsonb),
    'catalog', coalesce((
      SELECT jsonb_agg(app.catalog_item_json(to_jsonb(i)) ORDER BY i.updated_at DESC, i.item_number DESC)
      FROM app.catalog_items AS i WHERE i.tenant_id = p_tenant_id
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_quotation_set_status(
  p_tenant_id uuid,
  p_code text,
  p_status text,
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
  tz text := 'UTC';
  today date;
  allowed boolean;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL THEN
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
  today := (now() AT TIME ZONE tz)::date;

  IF p_status IS NULL OR p_status NOT IN ('Sent', 'Accepted', 'Rejected') THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO quote
  FROM app.quotations AS q
  WHERE q.tenant_id = p_tenant_id AND q.quotation_code = p_code
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  allowed := (quote.status = 'Draft' AND p_status = 'Sent')
    OR (quote.status = 'Sent' AND p_status IN ('Accepted', 'Rejected'));
  IF NOT allowed THEN
    RAISE EXCEPTION 'invalid_status_change' USING ERRCODE = '23514';
  END IF;
  IF p_status IN ('Sent', 'Accepted') AND quote.expiry_date < today THEN
    RAISE EXCEPTION 'quotation_expired' USING ERRCODE = '23514';
  END IF;

  UPDATE app.quotations SET status = p_status, updated_at = now()
  WHERE id = quote.id
  RETURNING * INTO quote;

  IF quote.status = 'Accepted' THEN
    PERFORM app.sync_catalog_from_quotation(p_tenant_id, quote);
  END IF;

  IF quote.lead_id IS NOT NULL THEN
    SELECT * INTO lead_row FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = quote.lead_id;
  END IF;

  RETURN app.quotation_json(
    to_jsonb(quote) || jsonb_build_object(
      'lead_code', lead_row.lead_code,
      'lead_first', lead_row.first_name,
      'lead_last', lead_row.last_name
    ),
    today,
    true
  );
END;
$$;

DO $$
DECLARE
  quote app.quotations%ROWTYPE;
BEGIN
  FOR quote IN
    SELECT * FROM app.quotations WHERE status = 'Accepted'
  LOOP
    PERFORM app.sync_catalog_from_quotation(quote.tenant_id, quote);
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION app.quotation_detail_field(jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.catalog_kind_from_item(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.money_or_zero(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.sync_catalog_from_quotation(uuid, app.quotations) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.lead_account_json(app.leads) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.lead_contact_json(app.leads) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_customers_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_customers_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_customers_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_customers_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_quotation_set_status(uuid, text, text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
