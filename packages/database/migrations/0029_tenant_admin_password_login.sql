-- Store tenant administrator password hashes and opaque sessions in the platform schema.
-- Tenant workspace sign-in verifies the hash in the API; plaintext passwords are never stored.
-- Rollback: drop the new session functions and table, restore platform_create_tenant from 0009,
-- then drop platform.tenant_admins.password_hash.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-21.

ALTER TABLE platform.tenant_admins
  ADD COLUMN IF NOT EXISTS password_hash text;

ALTER TABLE platform.tenant_admins
  DROP CONSTRAINT IF EXISTS tenant_admins_password_hash_check;

ALTER TABLE platform.tenant_admins
  ADD CONSTRAINT tenant_admins_password_hash_check CHECK (
    password_hash IS NULL
    OR password_hash ~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
  );

CREATE TABLE IF NOT EXISTS platform.tenant_admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_admin_id uuid NOT NULL REFERENCES platform.tenant_admins (id),
  access_token_hash text NOT NULL,
  refresh_token_hash text NOT NULL,
  access_expires_at timestamptz NOT NULL,
  refresh_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenant_admin_sessions_access_hash_unique UNIQUE (access_token_hash),
  CONSTRAINT tenant_admin_sessions_refresh_hash_unique UNIQUE (refresh_token_hash),
  CONSTRAINT tenant_admin_sessions_access_hash_check CHECK (access_token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT tenant_admin_sessions_refresh_hash_check CHECK (refresh_token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT tenant_admin_sessions_expiry_check CHECK (refresh_expires_at > access_expires_at)
);

CREATE INDEX IF NOT EXISTS tenant_admin_sessions_admin_idx
  ON platform.tenant_admin_sessions (tenant_admin_id, created_at DESC);

ALTER TABLE platform.tenant_admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_admin_sessions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.tenant_admin_sessions FROM PUBLIC;

DROP FUNCTION IF EXISTS public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text);

CREATE OR REPLACE FUNCTION public.platform_create_tenant(
  company_name text,
  workspace_slug text,
  owner_name text,
  owner_email text,
  plan_name text,
  created_by uuid,
  auth_user_id uuid,
  industry_name text DEFAULT NULL,
  password_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  new_tenant uuid;
  new_admin uuid;
  new_code text;
  plan_amount integer;
  clean_company text := btrim(company_name);
  clean_slug text := btrim(workspace_slug);
  clean_owner text := btrim(owner_name);
  clean_email text := lower(btrim(owner_email));
  clean_plan text := btrim(plan_name);
  clean_industry text := nullif(btrim(coalesce(industry_name, '')), '');
  clean_hash text := nullif(btrim(coalesce(password_hash, '')), '');
BEGIN
  IF clean_company IS NULL OR char_length(clean_company) < 1 OR char_length(clean_company) > 100
    OR clean_slug IS NULL OR char_length(clean_slug) < 1 OR char_length(clean_slug) > 80
    OR clean_owner IS NULL OR char_length(clean_owner) < 1 OR char_length(clean_owner) > 100
    OR clean_plan IS NULL OR char_length(clean_plan) < 1 OR char_length(clean_plan) > 80
    OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR created_by IS NULL
    OR auth_user_id IS NULL
    OR (clean_industry IS NOT NULL AND char_length(clean_industry) > 80)
    OR clean_hash IS NULL
    OR clean_hash !~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
  THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT monthly_amount_minor INTO plan_amount
  FROM platform.plans
  WHERE name = clean_plan AND active;
  IF plan_amount IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.tenants (
    name, slug, plan_name, owner_name, owner_email, created_by, monthly_amount_minor, renewal_at, industry
  )
  VALUES (
    clean_company,
    clean_slug,
    clean_plan,
    clean_owner,
    clean_email,
    created_by,
    plan_amount,
    now() + interval '1 month',
    clean_industry
  )
  RETURNING id, tenant_code INTO new_tenant, new_code;

  INSERT INTO platform.tenant_admins (
    tenant_id, name, email, auth_user_id, must_change_password, password_hash
  )
  VALUES (new_tenant, clean_owner, clean_email, auth_user_id, true, clean_hash)
  RETURNING id INTO new_admin;

  RETURN jsonb_build_object(
    'id', new_tenant,
    'tenantCode', new_code,
    'adminId', new_admin,
    'name', clean_company,
    'slug', clean_slug,
    'ownerName', clean_owner,
    'ownerEmail', clean_email,
    'planName', clean_plan,
    'status', 'active',
    'monthlyAmountMinor', plan_amount,
    'industry', clean_industry
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'tenant_exists' USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_login_record(login_email text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'adminId', admins.id,
    'tenantId', tenants.id,
    'passwordHash', admins.password_hash,
    'status', tenants.status,
    'mustChangePassword', admins.must_change_password,
    'adminEmail', admins.email
  )
  FROM platform.tenant_admins AS admins
  JOIN platform.tenants AS tenants ON tenants.id = admins.tenant_id
  WHERE admins.email = lower(btrim(login_email));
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
    'mustChangePassword', admins.must_change_password
  )
  FROM platform.tenant_admins AS admins
  JOIN platform.tenants AS tenants ON tenants.id = admins.tenant_id
  WHERE admins.id = tenant_admin_session_by_admin.admin_id
    AND tenants.status <> 'suspended';
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_open_session(
  admin_id uuid,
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
  IF admin_id IS NULL
    OR access_token_hash IS NULL
    OR refresh_token_hash IS NULL
    OR access_expires_at IS NULL
    OR refresh_expires_at IS NULL
    OR access_token_hash !~ '^[0-9a-f]{64}$'
    OR refresh_token_hash !~ '^[0-9a-f]{64}$'
    OR refresh_expires_at <= access_expires_at
  THEN
    RETURN false;
  END IF;

  INSERT INTO platform.tenant_admin_sessions (
    tenant_admin_id, access_token_hash, refresh_token_hash, access_expires_at, refresh_expires_at
  )
  VALUES (
    admin_id, access_token_hash, refresh_token_hash, access_expires_at, refresh_expires_at
  );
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
  SELECT public.tenant_admin_session_by_admin(sessions.tenant_admin_id)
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
  payload jsonb;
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

  payload := public.tenant_admin_session_by_admin(session_row.tenant_admin_id);
  RETURN payload;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_close_session(access_token_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  UPDATE platform.tenant_admin_sessions
  SET revoked_at = now()
  WHERE tenant_admin_sessions.access_token_hash = tenant_admin_close_session.access_token_hash
    AND revoked_at IS NULL;
  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_set_password(
  admin_id uuid,
  password_hash text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF admin_id IS NULL
    OR password_hash IS NULL
    OR password_hash !~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
  THEN
    RETURN false;
  END IF;

  UPDATE platform.tenant_admins
  SET
    password_hash = tenant_admin_set_password.password_hash,
    must_change_password = false
  WHERE tenant_admins.id = tenant_admin_set_password.admin_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_login_record(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_open_session(uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session_from_access(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_close_session(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_set_password(uuid, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_admin_sessions FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_login_record(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_open_session(uuid, text, text, timestamptz, timestamptz) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_from_access(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_close_session(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_set_password(uuid, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_admin_sessions FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_login_record(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_open_session(uuid, text, text, timestamptz, timestamptz) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_session_from_access(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_close_session(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_admin_set_password(uuid, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_login_record(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_session_by_admin(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_open_session(uuid, text, text, timestamptz, timestamptz) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_session_from_access(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_refresh_session(text, text, text, timestamptz, timestamptz) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_close_session(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_admin_set_password(uuid, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
