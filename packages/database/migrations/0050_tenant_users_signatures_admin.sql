-- Company employees, workspace sessions for those employees, and PNG signature stamps.
-- The company administrator stays in platform.tenant_admins. Employees sign in with the email
-- and password set by that administrator, and only the stored feature paths are granted.
-- Signature stamps stay in app.signature_stamps; image bytes are returned only through service-role RPCs.
-- Admin logs read the existing platform.audit_events rows for the signed-in company.
-- Rollback: restore the 0029 session functions, then drop the new functions and tables.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29.

CREATE TABLE IF NOT EXISTS platform.tenant_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  must_change_password boolean NOT NULL DEFAULT false,
  feature_paths jsonb NOT NULL DEFAULT '["/dashboard"]'::jsonb,
  created_by_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_users_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT tenant_users_email_unique UNIQUE (email),
  CONSTRAINT tenant_users_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  CONSTRAINT tenant_users_email_check CHECK (email = lower(email) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  CONSTRAINT tenant_users_password_hash_check CHECK (
    password_hash ~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
  ),
  CONSTRAINT tenant_users_feature_paths_check CHECK (jsonb_typeof(feature_paths) = 'array'),
  CONSTRAINT tenant_users_created_by_check CHECK (char_length(created_by_email) BETWEEN 3 AND 254)
);

CREATE INDEX IF NOT EXISTS tenant_users_tenant_created_idx
  ON platform.tenant_users (tenant_id, created_at DESC);

ALTER TABLE platform.tenant_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_users FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.tenant_users FROM PUBLIC;

ALTER TABLE platform.tenant_admin_sessions
  ALTER COLUMN tenant_admin_id DROP NOT NULL;

ALTER TABLE platform.tenant_admin_sessions
  ADD COLUMN IF NOT EXISTS tenant_user_id uuid REFERENCES platform.tenant_users (id);

ALTER TABLE platform.tenant_admin_sessions
  DROP CONSTRAINT IF EXISTS tenant_admin_sessions_principal_check;

ALTER TABLE platform.tenant_admin_sessions
  ADD CONSTRAINT tenant_admin_sessions_principal_check CHECK (
    (tenant_admin_id IS NOT NULL AND tenant_user_id IS NULL)
    OR (tenant_admin_id IS NULL AND tenant_user_id IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS tenant_admin_sessions_user_idx
  ON platform.tenant_admin_sessions (tenant_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS app.signature_stamps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  label text NOT NULL,
  file_name text NOT NULL,
  png_bytes bytea NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_by_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT signature_stamps_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT signature_stamps_label_check CHECK (char_length(btrim(label)) BETWEEN 1 AND 80),
  CONSTRAINT signature_stamps_file_name_check CHECK (char_length(btrim(file_name)) BETWEEN 1 AND 180),
  CONSTRAINT signature_stamps_png_check CHECK (octet_length(png_bytes) BETWEEN 8 AND 2097152),
  CONSTRAINT signature_stamps_created_by_check CHECK (char_length(created_by_email) BETWEEN 3 AND 254)
);

CREATE UNIQUE INDEX IF NOT EXISTS signature_stamps_tenant_default_idx
  ON app.signature_stamps (tenant_id)
  WHERE is_default;

CREATE INDEX IF NOT EXISTS signature_stamps_tenant_created_idx
  ON app.signature_stamps (tenant_id, created_at DESC);

ALTER TABLE app.signature_stamps ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.signature_stamps FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS signature_stamps_tenant_isolation ON app.signature_stamps;
CREATE POLICY signature_stamps_tenant_isolation ON app.signature_stamps
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
REVOKE ALL ON app.signature_stamps FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.signature_stamp_json(p_stamp app.signature_stamps, p_include_image boolean)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'id', p_stamp.id,
    'label', p_stamp.label,
    'fileName', p_stamp.file_name,
    'isDefault', p_stamp.is_default,
    'createdAt', p_stamp.created_at,
    'updatedAt', p_stamp.updated_at,
    'preview', CASE
      WHEN p_include_image THEN 'data:image/png;base64,' || encode(p_stamp.png_bytes, 'base64')
      ELSE NULL
    END
  );
$$;

CREATE OR REPLACE FUNCTION public.tenant_user_session_by_user(user_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'tenantId', tenants.id,
    'tenantCode', tenants.tenant_code,
    'tenantName', tenants.name,
    'slug', tenants.slug,
    'planName', tenants.plan_name,
    'status', tenants.status,
    'adminId', users.id,
    'adminName', users.name,
    'adminEmail', users.email,
    'mustChangePassword', users.must_change_password,
    'role', 'employee',
    'featurePaths', users.feature_paths
  )
  FROM platform.tenant_users AS users
  JOIN platform.tenants AS tenants ON tenants.id = users.tenant_id
  WHERE users.id = tenant_user_session_by_user.user_id
    AND tenants.status <> 'suspended';
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_session_by_admin(admin_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'tenantId', tenants.id,
    'tenantCode', tenants.tenant_code,
    'tenantName', tenants.name,
    'slug', tenants.slug,
    'planName', tenants.plan_name,
    'status', tenants.status,
    'adminId', admins.id,
    'adminName', admins.name,
    'adminEmail', admins.email,
    'mustChangePassword', admins.must_change_password,
    'role', 'company_admin',
    'featurePaths', '[]'::jsonb
  )
  FROM platform.tenant_admins AS admins
  JOIN platform.tenants AS tenants ON tenants.id = admins.tenant_id
  WHERE admins.id = tenant_admin_session_by_admin.admin_id
    AND tenants.status <> 'suspended';
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_login_record(login_email text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  clean_email text := lower(btrim(login_email));
  admin_row platform.tenant_admins%ROWTYPE;
  user_row platform.tenant_users%ROWTYPE;
  tenant_status text;
BEGIN
  SELECT * INTO admin_row FROM platform.tenant_admins WHERE email = clean_email;
  IF FOUND THEN
    SELECT status INTO tenant_status FROM platform.tenants WHERE id = admin_row.tenant_id;
    RETURN jsonb_build_object(
      'adminId', admin_row.id,
      'tenantId', admin_row.tenant_id,
      'passwordHash', admin_row.password_hash,
      'status', tenant_status,
      'mustChangePassword', admin_row.must_change_password,
      'adminEmail', admin_row.email,
      'role', 'company_admin'
    );
  END IF;

  SELECT * INTO user_row FROM platform.tenant_users WHERE email = clean_email;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT status INTO tenant_status FROM platform.tenants WHERE id = user_row.tenant_id;
  RETURN jsonb_build_object(
    'adminId', user_row.id,
    'tenantId', user_row.tenant_id,
    'passwordHash', user_row.password_hash,
    'status', tenant_status,
    'mustChangePassword', user_row.must_change_password,
    'adminEmail', user_row.email,
    'role', 'employee'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_open_session(
  principal_role text,
  principal_id uuid,
  access_token_hash text,
  refresh_token_hash text,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF principal_role IS NULL
    OR principal_id IS NULL
    OR access_token_hash IS NULL
    OR refresh_token_hash IS NULL
    OR access_expires_at IS NULL
    OR refresh_expires_at IS NULL
    OR access_token_hash !~ '^[0-9a-f]{64}$'
    OR refresh_token_hash !~ '^[0-9a-f]{64}$'
    OR refresh_expires_at <= access_expires_at
    OR principal_role NOT IN ('company_admin', 'employee')
  THEN
    RETURN false;
  END IF;

  IF principal_role = 'company_admin' THEN
    PERFORM 1 FROM platform.tenant_admins WHERE id = principal_id;
    IF NOT FOUND THEN
      RETURN false;
    END IF;
    INSERT INTO platform.tenant_admin_sessions (
      tenant_admin_id, access_token_hash, refresh_token_hash, access_expires_at, refresh_expires_at
    ) VALUES (
      principal_id, access_token_hash, refresh_token_hash, access_expires_at, refresh_expires_at
    );
  ELSE
    PERFORM 1 FROM platform.tenant_users WHERE id = principal_id;
    IF NOT FOUND THEN
      RETURN false;
    END IF;
    INSERT INTO platform.tenant_admin_sessions (
      tenant_user_id, access_token_hash, refresh_token_hash, access_expires_at, refresh_expires_at
    ) VALUES (
      principal_id, access_token_hash, refresh_token_hash, access_expires_at, refresh_expires_at
    );
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_session_from_access(access_token_hash text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT CASE
    WHEN sessions.tenant_admin_id IS NOT NULL THEN public.tenant_admin_session_by_admin(sessions.tenant_admin_id)
    ELSE public.tenant_user_session_by_user(sessions.tenant_user_id)
  END
  FROM platform.tenant_admin_sessions AS sessions
  WHERE sessions.access_token_hash = tenant_admin_session_from_access.access_token_hash
    AND sessions.revoked_at IS NULL
    AND sessions.access_expires_at > now();
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_refresh_session(
  refresh_token_hash text,
  next_access_token_hash text,
  next_refresh_token_hash text,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  session_row platform.tenant_admin_sessions%ROWTYPE;
BEGIN
  IF refresh_token_hash IS NULL
    OR next_access_token_hash IS NULL
    OR next_refresh_token_hash IS NULL
    OR access_expires_at IS NULL
    OR refresh_expires_at IS NULL
    OR refresh_token_hash !~ '^[0-9a-f]{64}$'
    OR next_access_token_hash !~ '^[0-9a-f]{64}$'
    OR next_refresh_token_hash !~ '^[0-9a-f]{64}$'
    OR refresh_expires_at <= access_expires_at
  THEN
    RETURN NULL;
  END IF;

  SELECT * INTO session_row
  FROM platform.tenant_admin_sessions
  WHERE tenant_admin_sessions.refresh_token_hash = tenant_admin_refresh_session.refresh_token_hash
    AND revoked_at IS NULL
    AND tenant_admin_sessions.refresh_expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE platform.tenant_admin_sessions
  SET
    access_token_hash = next_access_token_hash,
    refresh_token_hash = next_refresh_token_hash,
    access_expires_at = tenant_admin_refresh_session.access_expires_at,
    refresh_expires_at = tenant_admin_refresh_session.refresh_expires_at
  WHERE id = session_row.id;

  IF session_row.tenant_admin_id IS NOT NULL THEN
    RETURN public.tenant_admin_session_by_admin(session_row.tenant_admin_id);
  END IF;
  RETURN public.tenant_user_session_by_user(session_row.tenant_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_set_password(
  principal_role text,
  principal_id uuid,
  password_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF principal_id IS NULL
    OR password_hash IS NULL
    OR password_hash !~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
  THEN
    RETURN false;
  END IF;
  IF principal_role = 'company_admin' THEN
    UPDATE platform.tenant_admins
    SET password_hash = tenant_workspace_set_password.password_hash, must_change_password = false
    WHERE id = principal_id;
    RETURN FOUND;
  END IF;
  IF principal_role = 'employee' THEN
    UPDATE platform.tenant_users
    SET password_hash = tenant_workspace_set_password.password_hash, must_change_password = false, updated_at = now()
    WHERE id = principal_id;
    RETURN FOUND;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_users_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object(
    'users', coalesce(
      (
        SELECT jsonb_agg(person ORDER BY person ->> 'role', person ->> 'name')
        FROM (
          SELECT jsonb_build_object(
            'id', admins.id,
            'name', admins.name,
            'email', admins.email,
            'role', 'company_admin',
            'featurePaths', '[]'::jsonb
          ) AS person
          FROM platform.tenant_admins AS admins
          WHERE admins.tenant_id = p_tenant_id
          UNION ALL
          SELECT jsonb_build_object(
            'id', users.id,
            'name', users.name,
            'email', users.email,
            'role', 'employee',
            'featurePaths', users.feature_paths
          )
          FROM platform.tenant_users AS users
          WHERE users.tenant_id = p_tenant_id
        ) AS people
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_user_create(
  p_tenant_id uuid,
  p_name text,
  p_email text,
  p_password_hash text,
  p_feature_paths jsonb,
  p_created_by text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  created platform.tenant_users%ROWTYPE;
  clean_name text := btrim(p_name);
  clean_email text := lower(btrim(p_email));
BEGIN
  IF p_tenant_id IS NULL
    OR clean_name IS NULL OR char_length(clean_name) < 1 OR char_length(clean_name) > 100
    OR clean_email IS NULL OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR p_password_hash IS NULL
    OR p_password_hash !~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
    OR p_feature_paths IS NULL
    OR jsonb_typeof(p_feature_paths) <> 'array'
    OR p_created_by IS NULL
  THEN
    RAISE EXCEPTION 'invalid_user' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM platform.tenant_admins WHERE email = clean_email)
    OR EXISTS (SELECT 1 FROM platform.tenant_users WHERE email = clean_email)
  THEN
    RAISE EXCEPTION 'email_taken' USING ERRCODE = '23505';
  END IF;

  INSERT INTO platform.tenant_users (
    tenant_id, name, email, password_hash, must_change_password, feature_paths, created_by_email
  ) VALUES (
    p_tenant_id, clean_name, clean_email, p_password_hash, false, p_feature_paths, lower(btrim(p_created_by))
  )
  RETURNING * INTO created;

  RETURN jsonb_build_object(
    'id', created.id,
    'name', created.name,
    'email', created.email,
    'role', 'employee',
    'featurePaths', created.feature_paths
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_user_set_access(
  p_tenant_id uuid,
  p_user_id uuid,
  p_feature_paths jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  updated platform.tenant_users%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_user_id IS NULL OR p_feature_paths IS NULL OR jsonb_typeof(p_feature_paths) <> 'array' THEN
    RAISE EXCEPTION 'invalid_user' USING ERRCODE = '22023';
  END IF;
  UPDATE platform.tenant_users
  SET feature_paths = p_feature_paths, updated_at = now()
  WHERE tenant_id = p_tenant_id AND id = p_user_id
  RETURNING * INTO updated;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'id', updated.id,
    'name', updated.name,
    'email', updated.email,
    'role', 'employee',
    'featurePaths', updated.feature_paths
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_activity_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object(
    'events', coalesce(
      (
        SELECT jsonb_agg(event_row ORDER BY event_row."occurredAt" DESC)
        FROM (
          SELECT
            events.id,
            events.occurred_at AS "occurredAt",
            events.actor,
            events.action,
            events.target,
            events.detail
          FROM platform.audit_events AS events
          WHERE events.tenant_id = p_tenant_id
          ORDER BY events.occurred_at DESC, events.id DESC
          LIMIT 100
        ) AS event_row
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_signatures_list(p_tenant_id uuid)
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
  RETURN jsonb_build_object(
    'stamps', coalesce(
      (
        SELECT jsonb_agg(app.signature_stamp_json(stamps, true) ORDER BY stamps.is_default DESC, stamps.created_at DESC)
        FROM app.signature_stamps AS stamps
        WHERE stamps.tenant_id = p_tenant_id
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_signature_create(
  p_tenant_id uuid,
  p_label text,
  p_file_name text,
  p_png_base64 text,
  p_is_default boolean,
  p_created_by text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  created app.signature_stamps%ROWTYPE;
  png bytea;
  make_default boolean;
BEGIN
  IF p_tenant_id IS NULL OR p_png_base64 IS NULL THEN
    RAISE EXCEPTION 'invalid_signature' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  png := decode(p_png_base64, 'base64');
  IF octet_length(png) < 8 OR octet_length(png) > 2097152 OR substring(png from 1 for 8) <> decode('89504E470D0A1A0A', 'hex') THEN
    RAISE EXCEPTION 'invalid_signature' USING ERRCODE = '22023';
  END IF;
  make_default := coalesce(p_is_default, false) OR NOT EXISTS (
    SELECT 1 FROM app.signature_stamps WHERE tenant_id = p_tenant_id
  );
  IF make_default THEN
    UPDATE app.signature_stamps SET is_default = false, updated_at = now()
    WHERE tenant_id = p_tenant_id AND is_default;
  END IF;
  INSERT INTO app.signature_stamps (tenant_id, label, file_name, png_bytes, is_default, created_by_email)
  VALUES (
    p_tenant_id,
    btrim(p_label),
    btrim(p_file_name),
    png,
    make_default,
    lower(btrim(p_created_by))
  )
  RETURNING * INTO created;
  RETURN app.signature_stamp_json(created, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_signature_set_default(p_tenant_id uuid, p_stamp_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  updated app.signature_stamps%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_stamp_id IS NULL THEN
    RAISE EXCEPTION 'invalid_signature' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  PERFORM 1 FROM app.signature_stamps WHERE tenant_id = p_tenant_id AND id = p_stamp_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  UPDATE app.signature_stamps SET is_default = false, updated_at = now()
  WHERE tenant_id = p_tenant_id AND is_default;
  UPDATE app.signature_stamps SET is_default = true, updated_at = now()
  WHERE tenant_id = p_tenant_id AND id = p_stamp_id
  RETURNING * INTO updated;
  RETURN app.signature_stamp_json(updated, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_signature_delete(p_tenant_id uuid, p_stamp_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  was_default boolean;
  next_id uuid;
BEGIN
  IF p_tenant_id IS NULL OR p_stamp_id IS NULL THEN
    RAISE EXCEPTION 'invalid_signature' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT is_default INTO was_default
  FROM app.signature_stamps
  WHERE tenant_id = p_tenant_id AND id = p_stamp_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  DELETE FROM app.signature_stamps WHERE tenant_id = p_tenant_id AND id = p_stamp_id;
  IF was_default THEN
    SELECT id INTO next_id
    FROM app.signature_stamps
    WHERE tenant_id = p_tenant_id
    ORDER BY created_at DESC
    LIMIT 1;
    IF next_id IS NOT NULL THEN
      UPDATE app.signature_stamps SET is_default = true, updated_at = now() WHERE id = next_id;
    END IF;
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION app.signature_stamp_json(app.signature_stamps, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_user_session_by_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_login_record(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_open_session(text, uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_set_password(text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_users_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_user_create(uuid, text, text, text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_user_set_access(uuid, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_activity_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_signatures_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_signature_create(uuid, text, text, text, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_signature_set_default(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_signature_delete(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session_from_access(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_users FROM anon';
    EXECUTE 'REVOKE ALL ON app.signature_stamps FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_user_session_by_user(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_login_record(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_open_session(text, uuid, text, text, timestamptz, timestamptz) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_set_password(text, uuid, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_users_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_user_create(uuid, text, text, text, jsonb, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_user_set_access(uuid, uuid, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_activity_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signatures_list(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signature_create(uuid, text, text, text, boolean, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signature_set_default(uuid, uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signature_delete(uuid, uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_from_access(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_users FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.signature_stamps FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_user_session_by_user(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_login_record(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_open_session(text, uuid, text, text, timestamptz, timestamptz) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_set_password(text, uuid, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_users_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_user_create(uuid, text, text, text, jsonb, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_user_set_access(uuid, uuid, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_activity_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signatures_list(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signature_create(uuid, text, text, text, boolean, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signature_set_default(uuid, uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_signature_delete(uuid, uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_from_access(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_user_session_by_user(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_workspace_login_record(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_workspace_open_session(text, uuid, text, text, timestamptz, timestamptz) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_workspace_set_password(text, uuid, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_users_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_user_create(uuid, text, text, text, jsonb, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_user_set_access(uuid, uuid, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_activity_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_signatures_list(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_signature_create(uuid, text, text, text, boolean, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_signature_set_default(uuid, uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_signature_delete(uuid, uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_session_by_admin(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_session_from_access(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
