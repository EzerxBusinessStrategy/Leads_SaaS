-- Fix ambiguous account_code lookup in tenant contact RPCs from 0047.
-- Hosted 0047 is already applied; this follow-up replaces the two contact functions.
-- Rollback: restore the 0047 function bodies. No table changes.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-25.

CREATE OR REPLACE FUNCTION public.tenant_customer_contact_create(
  p_tenant_id uuid, p_owner_ref text, p_owner_name text, p_contact jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_number bigint;
  created app.customer_contacts%ROWTYPE;
  account_row app.customer_accounts%ROWTYPE;
  next_first text;
  requested_account_code text;
BEGIN
  IF p_tenant_id IS NULL OR p_contact IS NULL OR jsonb_typeof(p_contact) <> 'object' THEN
    RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023';
  END IF;
  next_first := btrim(coalesce(p_contact ->> 'firstName', ''));
  IF next_first = '' THEN RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023'; END IF;
  requested_account_code := nullif(btrim(coalesce(p_contact ->> 'accountCode', '')), '');
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF requested_account_code IS NOT NULL THEN
    SELECT * INTO account_row FROM app.customer_accounts AS accounts
    WHERE accounts.tenant_id = p_tenant_id AND accounts.account_code = requested_account_code;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023'; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('app.customer_contacts:' || p_tenant_id::text, 0));
  SELECT coalesce(max(contact_number), 0) + 1 INTO next_number
  FROM app.customer_contacts WHERE tenant_id = p_tenant_id;
  INSERT INTO app.customer_contacts (
    tenant_id, contact_number, account_id, first_name, last_name, email, phone, title, status,
    owner_ref, owner_name
  ) VALUES (
    p_tenant_id, next_number, account_row.id, next_first,
    left(btrim(coalesce(p_contact ->> 'lastName', '')), 80),
    left(btrim(coalesce(p_contact ->> 'email', '')), 254),
    left(btrim(coalesce(p_contact ->> 'phone', '')), 40),
    left(btrim(coalesce(p_contact ->> 'title', '')), 80),
    coalesce(nullif(btrim(p_contact ->> 'status'), ''), 'Active'),
    p_owner_ref, p_owner_name
  ) RETURNING * INTO created;
  RETURN app.customer_contact_json(to_jsonb(created), account_row.account_code, account_row.name);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_customer_contact_update(
  p_tenant_id uuid, p_code text, p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target_number bigint;
  updated app.customer_contacts%ROWTYPE;
  account_row app.customer_accounts%ROWTYPE;
  requested_account_code text;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^CTC-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF p_patch ? 'accountCode' THEN
    requested_account_code := nullif(btrim(coalesce(p_patch ->> 'accountCode', '')), '');
    IF requested_account_code IS NOT NULL THEN
      SELECT * INTO account_row FROM app.customer_accounts AS accounts
      WHERE accounts.tenant_id = p_tenant_id AND accounts.account_code = requested_account_code;
      IF NOT FOUND THEN RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023'; END IF;
    END IF;
  END IF;
  UPDATE app.customer_contacts AS c SET
    account_id = CASE WHEN p_patch ? 'accountCode' THEN account_row.id ELSE c.account_id END,
    first_name = CASE WHEN p_patch ? 'firstName' THEN btrim(p_patch ->> 'firstName') ELSE c.first_name END,
    last_name = CASE WHEN p_patch ? 'lastName' THEN left(btrim(p_patch ->> 'lastName'), 80) ELSE c.last_name END,
    email = CASE WHEN p_patch ? 'email' THEN left(btrim(p_patch ->> 'email'), 254) ELSE c.email END,
    phone = CASE WHEN p_patch ? 'phone' THEN left(btrim(p_patch ->> 'phone'), 40) ELSE c.phone END,
    title = CASE WHEN p_patch ? 'title' THEN left(btrim(p_patch ->> 'title'), 80) ELSE c.title END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE c.status END,
    updated_at = now()
  WHERE c.tenant_id = p_tenant_id AND c.contact_number = target_number
  RETURNING * INTO updated;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF btrim(updated.first_name) = '' OR updated.status NOT IN ('Active', 'Inactive') THEN
    RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO account_row FROM app.customer_accounts
  WHERE tenant_id = p_tenant_id AND id = updated.account_id;
  RETURN app.customer_contact_json(to_jsonb(updated), account_row.account_code, account_row.name);
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_customer_contact_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_customer_contact_update(uuid, text, jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_customer_contact_create(uuid, text, text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_customer_contact_update(uuid, text, jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_customer_contact_create(uuid, text, text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_customer_contact_update(uuid, text, jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_customer_contact_create(uuid, text, text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_customer_contact_update(uuid, text, jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
