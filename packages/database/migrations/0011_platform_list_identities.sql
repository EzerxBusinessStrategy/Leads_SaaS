-- List tenant administrator login identities for the Super Admin Identity Directory.
-- Rollback: drop public.platform_list_identities.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Uses platform.tenant_admins, platform.tenants, and auth.users only.

CREATE OR REPLACE FUNCTION public.platform_list_identities()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, auth, public, pg_temp
AS $$
DECLARE
  payload jsonb;
BEGIN
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', admins.id,
        'authUserId', admins.auth_user_id,
        'name', admins.name,
        'email', admins.email,
        'mobile',
          nullif(
            coalesce(
              nullif(btrim(users.phone), ''),
              nullif(btrim(users.raw_user_meta_data ->> 'mobile'), '')
            ),
            ''
          ),
        'status',
          CASE
            WHEN admins.auth_user_id IS NULL THEN 'unlinked'
            WHEN users.deleted_at IS NOT NULL THEN 'disabled'
            WHEN users.banned_until IS NOT NULL AND users.banned_until > timezone('utc', now()) THEN 'banned'
            WHEN admins.must_change_password THEN 'must_change_password'
            ELSE 'active'
          END,
        'membershipCount', 1,
        'membershipRole', 'administrator',
        'companyId', tenants.id,
        'companyName', tenants.name,
        'companySlug', tenants.slug,
        'lastSignInAt', users.last_sign_in_at,
        'createdAt', admins.created_at
      )
      ORDER BY tenants.name ASC, admins.email ASC
    ),
    '[]'::jsonb
  )
  INTO payload
  FROM platform.tenant_admins AS admins
  INNER JOIN platform.tenants AS tenants ON tenants.id = admins.tenant_id
  LEFT JOIN auth.users AS users ON users.id = admins.auth_user_id;

  RETURN payload;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_identities() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_identities() FROM anon;
REVOKE ALL ON FUNCTION public.platform_list_identities() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.platform_list_identities() TO service_role;
