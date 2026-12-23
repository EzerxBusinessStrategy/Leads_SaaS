-- Leads store inbound vs outbound separately from origin.
-- Scope: app.leads.lead_direction, app.lead_json, public.tenant_lead_create, public.tenant_lead_update.
-- Design notes:
--   * Origin remains the source (Manual entry, Website, Referral, Event, Partner, or a stored extra).
--   * lead_direction is Inbound or Outbound. Existing rows default to Inbound.
--   * Create accepts a missing leadDirection and stores Inbound so older API payloads stay valid.
--   * Invalid leadDirection values are rejected.
-- Rollback: restore app.lead_json, tenant_lead_create, and tenant_lead_update from 0030, then
--   drop the index, check constraint, and lead_direction column. Rolling back drops stored direction.
-- Deployment: not applied. Remote execution requires explicit authorization.

ALTER TABLE app.leads
  ADD COLUMN IF NOT EXISTS lead_direction text NOT NULL DEFAULT 'Inbound';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'leads_direction_check'
  ) THEN
    ALTER TABLE app.leads
      ADD CONSTRAINT leads_direction_check CHECK (lead_direction IN ('Inbound', 'Outbound'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS leads_tenant_direction_idx
  ON app.leads (tenant_id, lead_direction);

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
    'leadDirection', coalesce(nullif(row_json ->> 'lead_direction', ''), 'Inbound'),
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
  direction text;
BEGIN
  IF p_tenant_id IS NULL OR p_lead IS NULL OR jsonb_typeof(p_lead) <> 'object' THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  direction := coalesce(nullif(p_lead ->> 'leadDirection', ''), 'Inbound');
  IF direction NOT IN ('Inbound', 'Outbound') THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  PERFORM pg_advisory_xact_lock(hashtextextended('app.leads:' || p_tenant_id::text, 0));
  SELECT coalesce(max(lead_number), 0) + 1 INTO next_number
  FROM app.leads WHERE tenant_id = p_tenant_id;

  INSERT INTO app.leads (
    tenant_id, lead_number, first_name, last_name, email, phone, organization, purpose,
    request_for, address, country_iso, origin, lead_direction, owner_ref, owner_name, amount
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
    direction,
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
  IF p_patch ? 'leadDirection' AND (p_patch ->> 'leadDirection') NOT IN ('Inbound', 'Outbound') THEN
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
    lead_direction = CASE WHEN p_patch ? 'leadDirection' THEN p_patch ->> 'leadDirection' ELSE l.lead_direction END,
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

REVOKE ALL ON FUNCTION app.lead_json(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_lead_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_lead_update(uuid, text, jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
