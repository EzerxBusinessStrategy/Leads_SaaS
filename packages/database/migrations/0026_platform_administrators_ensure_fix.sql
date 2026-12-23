-- Fix bootstrap administrator ensure lookup.
-- The previous function compared administrators.auth_user_id to an unqualified
-- auth_user_id parameter, which PostgreSQL rejected as ambiguous.
-- Rollback: restore the 0024 function body.
-- Deployment: pending hosted apply on dsrkpowffwtmfcwelkwa after review.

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

  SELECT * INTO admin_row
  FROM platform.administrators
  WHERE platform.administrators.auth_user_id = platform_ensure_bootstrap_administrator.auth_user_id;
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
    platform_ensure_bootstrap_administrator.auth_user_id,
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

REVOKE ALL ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_ensure_bootstrap_administrator(uuid, text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
