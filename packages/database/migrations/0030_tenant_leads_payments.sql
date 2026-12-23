-- Tenant-owned leads and payments, plus the tenant dashboard read model.
-- Scope: app.leads, app.payments, helper app.current_tenant_id(), JSON shaping helpers, and
-- service-role-only public.tenant_* RPCs used by the NestJS API after it resolves the tenant
-- from a verified administrator session. Browsers never call these functions.
-- Rollback: drop the public.tenant_lead*/tenant_payment*/tenant_dashboard_summary functions,
-- the app.lead_json/app.payment_json/app.current_tenant_id helpers, then app.payments and
-- app.leads (in that order). Rolling back deletes tenant lead and payment rows.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21 (explicitly authorized).

CREATE SCHEMA IF NOT EXISTS app;

CREATE OR REPLACE FUNCTION app.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid;
$$;

CREATE TABLE IF NOT EXISTS app.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  lead_number bigint NOT NULL,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  organization text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT '',
  request_for text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  country_iso text NOT NULL DEFAULT 'IN',
  origin text NOT NULL DEFAULT 'Manual entry',
  whatsapp_status text NOT NULL DEFAULT 'Not sent',
  status text NOT NULL DEFAULT 'Pending',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  follow_up_action text,
  follow_up_date date,
  journey_archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT leads_tenant_number_unique UNIQUE (tenant_id, lead_number),
  CONSTRAINT leads_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT leads_number_check CHECK (lead_number > 0),
  CONSTRAINT leads_first_name_check CHECK (char_length(first_name) <= 100),
  CONSTRAINT leads_last_name_check CHECK (char_length(last_name) <= 100),
  CONSTRAINT leads_email_check CHECK (char_length(email) <= 254),
  CONSTRAINT leads_phone_check CHECK (char_length(phone) <= 40),
  CONSTRAINT leads_organization_check CHECK (char_length(organization) <= 160),
  CONSTRAINT leads_purpose_check CHECK (char_length(purpose) <= 200),
  CONSTRAINT leads_request_for_check CHECK (char_length(request_for) <= 200),
  CONSTRAINT leads_address_check CHECK (char_length(address) <= 300),
  CONSTRAINT leads_country_check CHECK (country_iso ~ '^[A-Z]{2}$'),
  CONSTRAINT leads_origin_check CHECK (char_length(origin) BETWEEN 1 AND 60),
  CONSTRAINT leads_whatsapp_check CHECK (char_length(whatsapp_status) BETWEEN 1 AND 40),
  CONSTRAINT leads_status_check CHECK (char_length(status) BETWEEN 1 AND 60),
  CONSTRAINT leads_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT leads_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100),
  CONSTRAINT leads_amount_check CHECK (amount >= 0 AND amount < 1000000000000),
  CONSTRAINT leads_follow_up_pair_check CHECK (
    (follow_up_action IS NULL AND follow_up_date IS NULL)
    OR (follow_up_action IS NOT NULL AND follow_up_date IS NOT NULL
        AND char_length(follow_up_action) BETWEEN 1 AND 150)
  ),
  CONSTRAINT leads_identity_check CHECK (
    char_length(btrim(first_name || last_name || organization)) > 0
  )
);

CREATE INDEX IF NOT EXISTS leads_tenant_created_idx
  ON app.leads (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS leads_tenant_status_idx
  ON app.leads (tenant_id, status);
CREATE INDEX IF NOT EXISTS leads_tenant_follow_up_idx
  ON app.leads (tenant_id, follow_up_date)
  WHERE follow_up_date IS NOT NULL;

CREATE TABLE IF NOT EXISTS app.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  payment_number bigint NOT NULL,
  name text NOT NULL,
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Draft',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  amount numeric(14, 2) NOT NULL DEFAULT 0,
  lead_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_tenant_number_unique UNIQUE (tenant_id, payment_number),
  CONSTRAINT payments_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT payments_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT payments_number_check CHECK (payment_number > 0),
  CONSTRAINT payments_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  CONSTRAINT payments_detail_check CHECK (char_length(detail) <= 300),
  CONSTRAINT payments_status_check CHECK (
    status IN ('Draft', 'Pending', 'Received', 'Overdue', 'Cancelled')
  ),
  CONSTRAINT payments_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT payments_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100),
  CONSTRAINT payments_amount_check CHECK (amount >= 0 AND amount < 1000000000000)
);

CREATE INDEX IF NOT EXISTS payments_tenant_status_idx
  ON app.payments (tenant_id, status);
CREATE INDEX IF NOT EXISTS payments_tenant_created_idx
  ON app.payments (tenant_id, created_at DESC);

ALTER TABLE app.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.leads FORCE ROW LEVEL SECURITY;
ALTER TABLE app.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.payments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS leads_tenant_isolation ON app.leads;
CREATE POLICY leads_tenant_isolation ON app.leads
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

DROP POLICY IF EXISTS payments_tenant_isolation ON app.payments;
CREATE POLICY payments_tenant_isolation ON app.payments
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.leads FROM PUBLIC;
REVOKE ALL ON app.payments FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.lead_json(row_json jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'code', 'LD-' || lpad(row_json ->> 'lead_number', 6, '0'),
    'firstName', row_json ->> 'first_name',
    'lastName', row_json ->> 'last_name',
    'email', row_json ->> 'email',
    'phone', row_json ->> 'phone',
    'organization', row_json ->> 'organization',
    'purpose', row_json ->> 'purpose',
    'requestFor', row_json ->> 'request_for',
    'address', row_json ->> 'address',
    'countryIso', row_json ->> 'country_iso',
    'origin', row_json ->> 'origin',
    'whatsappStatus', row_json ->> 'whatsapp_status',
    'status', row_json ->> 'status',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'amount', row_json ->> 'amount',
    'followUp', CASE
      WHEN row_json ->> 'follow_up_date' IS NULL THEN 'null'::jsonb
      ELSE jsonb_build_object(
        'action', coalesce(row_json ->> 'follow_up_action', ''),
        'date', row_json ->> 'follow_up_date'
      )
    END,
    'journeyArchivedAt', row_json -> 'journey_archived_at',
    'deleted', (row_json ->> 'deleted_at') IS NOT NULL,
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

CREATE OR REPLACE FUNCTION app.payment_json(row_json jsonb, lead_code text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'code', 'PAY-' || lpad(row_json ->> 'payment_number', 6, '0'),
    'name', row_json ->> 'name',
    'detail', row_json ->> 'detail',
    'status', row_json ->> 'status',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'amount', row_json ->> 'amount',
    'leadCode', lead_code,
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

REVOKE ALL ON FUNCTION app.current_tenant_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION app.lead_json(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.payment_json(jsonb, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.tenant_leads_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  RETURN (
    SELECT coalesce(
      jsonb_agg(app.lead_json(to_jsonb(l)) ORDER BY l.created_at DESC, l.lead_number DESC),
      '[]'::jsonb
    )
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_lead_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_lead jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_number bigint;
  created app.leads%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_lead IS NULL OR jsonb_typeof(p_lead) <> 'object' THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  PERFORM pg_advisory_xact_lock(hashtextextended('app.leads:' || p_tenant_id::text, 0));
  SELECT coalesce(max(lead_number), 0) + 1 INTO next_number
  FROM app.leads WHERE tenant_id = p_tenant_id;

  INSERT INTO app.leads (
    tenant_id, lead_number, first_name, last_name, email, phone, organization, purpose,
    request_for, address, country_iso, origin, owner_ref, owner_name, amount
  )
  VALUES (
    p_tenant_id,
    next_number,
    coalesce(p_lead ->> 'firstName', ''),
    coalesce(p_lead ->> 'lastName', ''),
    coalesce(p_lead ->> 'email', ''),
    coalesce(p_lead ->> 'phone', ''),
    coalesce(p_lead ->> 'organization', ''),
    coalesce(p_lead ->> 'purpose', ''),
    coalesce(p_lead ->> 'requestFor', ''),
    coalesce(p_lead ->> 'address', ''),
    coalesce(p_lead ->> 'countryIso', 'IN'),
    coalesce(p_lead ->> 'origin', 'Manual entry'),
    p_owner_ref,
    p_owner_name,
    coalesce((p_lead ->> 'amount')::numeric, 0)
  )
  RETURNING * INTO created;
  RETURN app.lead_json(to_jsonb(created));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_lead_update(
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
  updated app.leads%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^LD-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  UPDATE app.leads AS l
  SET
    first_name = CASE WHEN p_patch ? 'firstName' THEN p_patch ->> 'firstName' ELSE l.first_name END,
    last_name = CASE WHEN p_patch ? 'lastName' THEN p_patch ->> 'lastName' ELSE l.last_name END,
    email = CASE WHEN p_patch ? 'email' THEN p_patch ->> 'email' ELSE l.email END,
    phone = CASE WHEN p_patch ? 'phone' THEN p_patch ->> 'phone' ELSE l.phone END,
    organization = CASE WHEN p_patch ? 'organization' THEN p_patch ->> 'organization' ELSE l.organization END,
    purpose = CASE WHEN p_patch ? 'purpose' THEN p_patch ->> 'purpose' ELSE l.purpose END,
    request_for = CASE WHEN p_patch ? 'requestFor' THEN p_patch ->> 'requestFor' ELSE l.request_for END,
    address = CASE WHEN p_patch ? 'address' THEN p_patch ->> 'address' ELSE l.address END,
    country_iso = CASE WHEN p_patch ? 'countryIso' THEN p_patch ->> 'countryIso' ELSE l.country_iso END,
    origin = CASE WHEN p_patch ? 'origin' THEN p_patch ->> 'origin' ELSE l.origin END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE l.status END,
    amount = CASE WHEN p_patch ? 'amount' THEN (p_patch ->> 'amount')::numeric ELSE l.amount END,
    follow_up_action = CASE
      WHEN NOT (p_patch ? 'followUp') THEN l.follow_up_action
      WHEN jsonb_typeof(p_patch -> 'followUp') = 'object' THEN p_patch -> 'followUp' ->> 'action'
      ELSE NULL
    END,
    follow_up_date = CASE
      WHEN NOT (p_patch ? 'followUp') THEN l.follow_up_date
      WHEN jsonb_typeof(p_patch -> 'followUp') = 'object' THEN (p_patch -> 'followUp' ->> 'date')::date
      ELSE NULL
    END,
    deleted_at = CASE
      WHEN NOT (p_patch ? 'deleted') THEN l.deleted_at
      WHEN (p_patch ->> 'deleted')::boolean THEN coalesce(l.deleted_at, now())
      ELSE NULL
    END,
    journey_archived_at = CASE
      WHEN p_patch ? 'journeyArchived' AND (p_patch ->> 'journeyArchived')::boolean
        THEN coalesce(l.journey_archived_at, now())
      ELSE l.journey_archived_at
    END,
    updated_at = now()
  WHERE l.tenant_id = p_tenant_id AND l.lead_number = target_number
  RETURNING l.* INTO updated;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN app.lead_json(to_jsonb(updated));
END;
$$;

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
        app.payment_json(
          to_jsonb(p),
          CASE WHEN l.lead_number IS NULL THEN NULL ELSE 'LD-' || lpad(l.lead_number::text, 6, '0') END
        )
        ORDER BY p.created_at DESC, p.payment_number DESC
      ),
      '[]'::jsonb
    )
    FROM app.payments AS p
    LEFT JOIN app.leads AS l ON l.tenant_id = p.tenant_id AND l.id = p.lead_id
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
  IF linked_lead_code IS NOT NULL THEN
    SELECT l.id INTO linked_lead_id
    FROM app.leads AS l
    WHERE l.tenant_id = p_tenant_id
      AND l.lead_number = substring(linked_lead_code FROM '^LD-([0-9]{1,12})$')::bigint;
    IF linked_lead_id IS NULL THEN
      RAISE EXCEPTION 'invalid_payment' USING ERRCODE = '22023';
    END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('app.payments:' || p_tenant_id::text, 0));
  SELECT coalesce(max(payment_number), 0) + 1 INTO next_number
  FROM app.payments WHERE tenant_id = p_tenant_id;

  INSERT INTO app.payments (
    tenant_id, payment_number, name, detail, owner_ref, owner_name, amount, lead_id
  )
  VALUES (
    p_tenant_id,
    next_number,
    p_payment ->> 'name',
    coalesce(p_payment ->> 'detail', ''),
    p_owner_ref,
    p_owner_name,
    coalesce((p_payment ->> 'amount')::numeric, 0),
    linked_lead_id
  )
  RETURNING * INTO created;
  RETURN app.payment_json(to_jsonb(created), linked_lead_code);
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
  updated app.payments%ROWTYPE;
  linked_lead_code text;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payment' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^PAY-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  UPDATE app.payments AS p
  SET
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE p.status END,
    updated_at = now()
  WHERE p.tenant_id = p_tenant_id AND p.payment_number = target_number
  RETURNING p.* INTO updated;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT 'LD-' || lpad(l.lead_number::text, 6, '0') INTO linked_lead_code
  FROM app.leads AS l
  WHERE l.tenant_id = updated.tenant_id AND l.id = updated.lead_id;
  RETURN app.payment_json(to_jsonb(updated), linked_lead_code);
END;
$$;

-- Dashboard read model. Every figure is computed from the tenant's rows only.
-- Population: leads that are not recycled (deleted flag or Archived/Deleted status).
-- Open pipeline: population minus Converted, Rejected, and Disqualified.
CREATE OR REPLACE FUNCTION public.tenant_dashboard_summary(
  p_tenant_id uuid,
  p_filters jsonb,
  p_viewer_ref text,
  p_include_leads boolean,
  p_include_payments boolean,
  p_include_team boolean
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
  f_from date := nullif(filters ->> 'from', '')::date;
  f_to date := nullif(filters ->> 'to', '')::date;
  f_owner text := nullif(filters ->> 'owner', '');
  f_status text := nullif(filters ->> 'status', '');
  f_source text := nullif(filters ->> 'source', '');
  f_min numeric := nullif(filters ->> 'minAmount', '')::numeric;
  f_max numeric := nullif(filters ->> 'maxAmount', '')::numeric;
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = filters ->> 'timezone') THEN
    tz := filters ->> 'timezone';
  END IF;
  today := (now() AT TIME ZONE tz)::date;

  WITH base AS (
    SELECT l.*
    FROM app.leads AS l
    WHERE p_include_leads
      AND l.tenant_id = p_tenant_id
      AND l.deleted_at IS NULL
      AND l.status NOT IN ('Archived', 'Deleted')
  ),
  matched AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_from IS NULL OR (b.created_at AT TIME ZONE tz)::date >= f_from)
      AND (f_to IS NULL OR (b.created_at AT TIME ZONE tz)::date <= f_to)
      AND (f_owner IS NULL OR b.owner_ref = f_owner)
      AND (f_status IS NULL OR b.status = f_status)
      AND (f_source IS NULL OR b.origin = f_source)
      AND (f_min IS NULL OR b.amount >= f_min)
      AND (f_max IS NULL OR b.amount <= f_max)
  ),
  open_leads AS (
    SELECT m.* FROM matched AS m
    WHERE m.status NOT IN ('Converted', 'Rejected', 'Disqualified')
  ),
  mine AS (
    SELECT m.* FROM matched AS m
    WHERE m.follow_up_date IS NOT NULL AND m.owner_ref = p_viewer_ref
  )
  SELECT jsonb_build_object(
    'timezone', tz,
    'today', today,
    'generatedAt', now(),
    'totalLeads', (SELECT count(*) FROM base),
    'matchingLeads', (SELECT count(*) FROM matched),
    'openOpportunities', (SELECT count(*) FROM open_leads),
    'convertedLeads', (SELECT count(*) FROM matched WHERE status = 'Converted'),
    'conversionRate', CASE
      WHEN (SELECT count(*) FROM matched) = 0 THEN 0
      ELSE round(
        100.0 * (SELECT count(*) FROM matched WHERE status = 'Converted')
        / (SELECT count(*) FROM matched)
      )::int
    END,
    'pipelineValue', (SELECT coalesce(sum(amount), 0)::text FROM open_leads),
    'filterOptions', jsonb_build_object(
      'owners', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('ref', o.owner_ref, 'name', o.owner_name) ORDER BY o.owner_name), '[]'::jsonb)
        FROM (SELECT owner_ref, max(owner_name) AS owner_name FROM base GROUP BY owner_ref) AS o
      ),
      'statuses', (
        SELECT coalesce(jsonb_agg(s.status ORDER BY s.status), '[]'::jsonb)
        FROM (SELECT DISTINCT status FROM base) AS s
      ),
      'sources', (
        SELECT coalesce(jsonb_agg(s.origin ORDER BY s.origin), '[]'::jsonb)
        FROM (SELECT DISTINCT origin FROM base WHERE origin <> '') AS s
      )
    ),
    'stages', (
      SELECT coalesce(
        jsonb_agg(jsonb_build_object('status', g.status, 'count', g.lead_count, 'value', g.total::text) ORDER BY g.status),
        '[]'::jsonb
      )
      FROM (
        SELECT status, count(*) AS lead_count, coalesce(sum(amount), 0) AS total
        FROM open_leads GROUP BY status
      ) AS g
    ),
    'followUps', jsonb_build_object(
      'total', (SELECT count(*) FROM mine),
      'overdue', (SELECT count(*) FROM mine WHERE follow_up_date < today),
      'today', (SELECT count(*) FROM mine WHERE follow_up_date = today),
      'upcoming', (SELECT count(*) FROM mine WHERE follow_up_date > today),
      'mine', (
        SELECT coalesce(jsonb_agg(app.lead_json(to_jsonb(f)) ORDER BY f.follow_up_date, f.lead_number), '[]'::jsonb)
        FROM (SELECT * FROM mine ORDER BY follow_up_date, lead_number LIMIT 4) AS f
      ),
      'team', CASE WHEN p_include_team THEN (
        SELECT coalesce(jsonb_agg(app.lead_json(to_jsonb(t)) ORDER BY t.follow_up_date, t.lead_number), '[]'::jsonb)
        FROM (
          SELECT * FROM matched
          WHERE follow_up_date IS NOT NULL AND owner_ref <> p_viewer_ref
          ORDER BY follow_up_date, lead_number LIMIT 50
        ) AS t
      ) ELSE '[]'::jsonb END
    ),
    'recent', (
      SELECT coalesce(jsonb_agg(app.lead_json(to_jsonb(r)) ORDER BY r.updated_at DESC, r.lead_number DESC), '[]'::jsonb)
      FROM (SELECT * FROM matched ORDER BY updated_at DESC, lead_number DESC LIMIT 4) AS r
    ),
    'paymentsReceived', CASE WHEN p_include_payments THEN (
      SELECT coalesce(sum(p.amount), 0)::text
      FROM app.payments AS p
      WHERE p.tenant_id = p_tenant_id AND p.status = 'Received'
    ) ELSE NULL END
  )
  INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_leads_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_payments_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_dashboard_summary(uuid, jsonb, text, boolean, boolean, boolean) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.leads FROM anon';
    EXECUTE 'REVOKE ALL ON app.payments FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_leads_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payments_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_dashboard_summary(uuid, jsonb, text, boolean, boolean, boolean) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.leads FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.payments FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_leads_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payments_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_dashboard_summary(uuid, jsonb, text, boolean, boolean, boolean) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_leads_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_payments_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_payment_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_payment_update(uuid, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_dashboard_summary(uuid, jsonb, text, boolean, boolean, boolean) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
