-- Super Admin platform administrator directory and role records.
-- Stores internal operators separately from tenant employees.
-- Does not grant access to tenant business records, passwords, or tokens.
-- Rollback: drop the public functions, then platform.administrators and the code sequence.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE SEQUENCE IF NOT EXISTS platform.administrator_code_seq;
REVOKE ALL ON SEQUENCE platform.administrator_code_seq FROM PUBLIC;

CREATE TABLE IF NOT EXISTS platform.administrators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  administrator_code text NOT NULL,
  auth_user_id uuid NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  status text NOT NULL DEFAULT 'invited',
  must_change_password boolean NOT NULL DEFAULT true,
  invited_by uuid,
  invited_at timestamptz,
  activated_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT administrators_code_key UNIQUE (administrator_code),
  CONSTRAINT administrators_auth_user_key UNIQUE (auth_user_id),
  CONSTRAINT administrators_email_key UNIQUE (email),
  CONSTRAINT administrators_code_check CHECK (administrator_code ~ '^ADM-[0-9]{6}$'),
  CONSTRAINT administrators_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  CONSTRAINT administrators_email_check CHECK (
    email = lower(email) AND email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  CONSTRAINT administrators_role_check CHECK (
    role IN ('Super Admin', 'Technical Administrator', 'Auditor')
  ),
  CONSTRAINT administrators_status_check CHECK (
    status IN ('invited', 'active', 'suspended', 'revoked')
  )
);

CREATE INDEX IF NOT EXISTS administrators_status_updated_idx
  ON platform.administrators (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS administrators_role_idx
  ON platform.administrators (role);

ALTER TABLE platform.administrators ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.administrators FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.administrators FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.next_administrator_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN 'ADM-' || lpad(nextval('platform.administrator_code_seq')::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION platform.administrator_mfa(target_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = auth, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1
      FROM auth.mfa_factors AS factors
      WHERE factors.user_id = target_user
        AND factors.status = 'verified'
    ) THEN 'Enrolled'
    ELSE 'Not enrolled'
  END;
$$;

CREATE OR REPLACE FUNCTION platform.administrator_payload(target_administrator uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, auth, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
  auth_email text;
  auth_last_login timestamptz;
BEGIN
  SELECT * INTO admin_row FROM platform.administrators WHERE id = target_administrator;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT lower(users.email), users.last_sign_in_at
    INTO auth_email, auth_last_login
  FROM auth.users AS users
  WHERE users.id = admin_row.auth_user_id;
  RETURN jsonb_build_object(
    'id', admin_row.administrator_code,
    'recordId', admin_row.id,
    'authUserId', admin_row.auth_user_id,
    'name', admin_row.name,
    'email', coalesce(auth_email, admin_row.email),
    'role', admin_row.role,
    'status', admin_row.status,
    'mfa', platform.administrator_mfa(admin_row.auth_user_id),
    'mustChangePassword', admin_row.must_change_password,
    'lastLoginAt', coalesce(admin_row.last_login_at, auth_last_login),
    'invitedAt', admin_row.invited_at,
    'activatedAt', admin_row.activated_at,
    'createdAt', admin_row.created_at,
    'updatedAt', admin_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.find_administrator(administrator_key text)
RETURNS platform.administrators
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
BEGIN
  IF administrator_key IS NULL OR btrim(administrator_key) = '' THEN
    RETURN NULL;
  END IF;
  SELECT * INTO admin_row
  FROM platform.administrators
  WHERE administrator_code = btrim(administrator_key)
     OR id::text = btrim(administrator_key)
     OR auth_user_id::text = btrim(administrator_key);
  RETURN admin_row;
END;
$$;

CREATE OR REPLACE FUNCTION platform.active_super_admin_count(exclude_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT count(*)::integer
  FROM platform.administrators
  WHERE role = 'Super Admin'
    AND status IN ('invited', 'active')
    AND (exclude_id IS NULL OR id <> exclude_id);
$$;

CREATE OR REPLACE FUNCTION public.platform_list_administrators()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN coalesce(
    (
      SELECT jsonb_agg(platform.administrator_payload(administrators.id) ORDER BY administrators.created_at ASC)
      FROM platform.administrators AS administrators
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_administrator(administrator_key text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
BEGIN
  admin_row := platform.find_administrator(administrator_key);
  IF admin_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_administrator_by_user(auth_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
BEGIN
  IF auth_user_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT * INTO admin_row
  FROM platform.administrators
  WHERE platform.administrators.auth_user_id = platform_get_administrator_by_user.auth_user_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_find_administrator_by_email(admin_email text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
  normalized text;
BEGIN
  normalized := lower(btrim(coalesce(admin_email, '')));
  IF normalized = '' THEN
    RETURN NULL;
  END IF;
  SELECT * INTO admin_row FROM platform.administrators WHERE email = normalized;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_ensure_bootstrap_administrator(
  auth_user_id uuid,
  admin_email text,
  admin_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
  normalized_email text;
  normalized_name text;
BEGIN
  IF auth_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_administrator' USING ERRCODE = '22023';
  END IF;
  normalized_email := lower(btrim(coalesce(admin_email, '')));
  normalized_name := btrim(coalesce(admin_name, ''));
  IF normalized_email = '' OR normalized_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'invalid_administrator' USING ERRCODE = '22023';
  END IF;
  IF normalized_name = '' THEN
    normalized_name := 'Super Admin';
  END IF;

  SELECT * INTO admin_row FROM platform.administrators WHERE administrators.auth_user_id = auth_user_id;
  IF FOUND THEN
    UPDATE platform.administrators
    SET
      email = normalized_email,
      name = CASE WHEN btrim(platform.administrators.name) = '' THEN normalized_name ELSE platform.administrators.name END,
      role = CASE
        WHEN platform.active_super_admin_count(platform.administrators.id) = 0 THEN 'Super Admin'
        ELSE platform.administrators.role
      END,
      must_change_password = false,
      activated_at = coalesce(platform.administrators.activated_at, now()),
      updated_at = now()
    WHERE id = admin_row.id
    RETURNING * INTO admin_row;
    RETURN platform.administrator_payload(admin_row.id);
  END IF;

  INSERT INTO platform.administrators (
    administrator_code,
    auth_user_id,
    name,
    email,
    role,
    status,
    must_change_password,
    invited_at,
    activated_at
  ) VALUES (
    platform.next_administrator_code(),
    auth_user_id,
    normalized_name,
    normalized_email,
    'Super Admin',
    'active',
    false,
    now(),
    now()
  )
  RETURNING * INTO admin_row;

  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_create_administrator(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
  next_name text;
  next_email text;
  next_role text;
  next_auth uuid;
  next_invited_by uuid;
BEGIN
  next_name := btrim(coalesce(payload ->> 'name', ''));
  next_email := lower(btrim(coalesce(payload ->> 'email', '')));
  next_role := btrim(coalesce(payload ->> 'role', ''));
  BEGIN
    next_auth := (payload ->> 'authUserId')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'invalid_administrator' USING ERRCODE = '22023';
  END;
  BEGIN
    next_invited_by := nullif(payload ->> 'invitedBy', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    next_invited_by := NULL;
  END;

  IF next_auth IS NULL
    OR char_length(next_name) NOT BETWEEN 1 AND 160
    OR next_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR next_role NOT IN ('Super Admin', 'Technical Administrator', 'Auditor')
  THEN
    RAISE EXCEPTION 'invalid_administrator' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.administrators (
    administrator_code,
    auth_user_id,
    name,
    email,
    role,
    status,
    must_change_password,
    invited_by,
    invited_at
  ) VALUES (
    platform.next_administrator_code(),
    next_auth,
    next_name,
    next_email,
    next_role,
    'invited',
    true,
    next_invited_by,
    now()
  )
  RETURNING * INTO admin_row;

  RETURN platform.administrator_payload(admin_row.id);
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'administrator_exists' USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_administrator(administrator_key text, payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
  next_name text;
  next_role text;
  next_status text;
BEGIN
  admin_row := platform.find_administrator(administrator_key);
  IF admin_row.id IS NULL THEN
    RAISE EXCEPTION 'administrator_not_found' USING ERRCODE = 'P0002';
  END IF;

  next_name := CASE
    WHEN payload ? 'name' THEN btrim(coalesce(payload ->> 'name', ''))
    ELSE admin_row.name
  END;
  next_role := CASE
    WHEN payload ? 'role' THEN btrim(coalesce(payload ->> 'role', ''))
    ELSE admin_row.role
  END;
  next_status := CASE
    WHEN payload ? 'status' THEN btrim(coalesce(payload ->> 'status', ''))
    ELSE admin_row.status
  END;

  IF char_length(next_name) NOT BETWEEN 1 AND 160
    OR next_role NOT IN ('Super Admin', 'Technical Administrator', 'Auditor')
    OR next_status NOT IN ('invited', 'active', 'suspended', 'revoked')
  THEN
    RAISE EXCEPTION 'invalid_administrator' USING ERRCODE = '22023';
  END IF;

  IF admin_row.status = 'invited' AND next_status = 'active' AND admin_row.must_change_password THEN
    RAISE EXCEPTION 'administrator_password_required' USING ERRCODE = '22023';
  END IF;

  IF admin_row.role = 'Super Admin'
    AND admin_row.status IN ('invited', 'active')
    AND (next_role <> 'Super Admin' OR next_status NOT IN ('invited', 'active'))
    AND platform.active_super_admin_count(admin_row.id) = 0
  THEN
    RAISE EXCEPTION 'last_super_admin' USING ERRCODE = '22023';
  END IF;

  UPDATE platform.administrators
  SET
    name = next_name,
    role = next_role,
    status = next_status,
    activated_at = CASE
      WHEN next_status = 'active' THEN coalesce(platform.administrators.activated_at, now())
      ELSE platform.administrators.activated_at
    END,
    updated_at = now()
  WHERE id = admin_row.id
  RETURNING * INTO admin_row;

  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_record_administrator_login(auth_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
BEGIN
  UPDATE platform.administrators
  SET last_login_at = now(), updated_at = now()
  WHERE administrators.auth_user_id = platform_record_administrator_login.auth_user_id
    AND status IN ('invited', 'active')
  RETURNING * INTO admin_row;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_activate_administrator(auth_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  admin_row platform.administrators%ROWTYPE;
BEGIN
  UPDATE platform.administrators
  SET
    status = CASE WHEN status = 'invited' THEN 'active' ELSE status END,
    must_change_password = false,
    activated_at = coalesce(activated_at, now()),
    updated_at = now()
  WHERE administrators.auth_user_id = platform_activate_administrator.auth_user_id
    AND status IN ('invited', 'active')
  RETURNING * INTO admin_row;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN platform.administrator_payload(admin_row.id);
END;
$$;

REVOKE ALL ON FUNCTION platform.next_administrator_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.administrator_mfa(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.administrator_payload(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.find_administrator(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.active_super_admin_count(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_administrators() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_administrator(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_administrator_by_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_find_administrator_by_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_administrator(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_administrator(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_administrator_login(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_activate_administrator(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.administrators FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_administrators() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_administrator(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_administrator_by_user(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_find_administrator_by_email(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_administrator(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_administrator(text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_administrator_login(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_activate_administrator(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.administrators FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_administrators() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_administrator(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_administrator_by_user(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_find_administrator_by_email(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_administrator(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_administrator(text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_administrator_login(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_activate_administrator(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_administrators() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_administrator(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_administrator_by_user(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_find_administrator_by_email(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_administrator(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_administrator(text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_administrator_login(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_activate_administrator(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
