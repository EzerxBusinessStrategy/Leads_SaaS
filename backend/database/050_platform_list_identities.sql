-- 050 | public.platform_list_identities()
-- Owner: platform operations. Super Admin Identity Directory source.
-- Purpose: Return tenant administrator login identities with company membership metadata.
-- Source: packages/database/migrations/0011_platform_list_identities.sql
-- REFERENCE ONLY: do not run this file as a migration.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Tables read: platform.tenant_admins, platform.tenants, auth.users.
-- No new application table.

CREATE OR REPLACE FUNCTION public.platform_list_identities()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, auth, public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'REFERENCE ONLY';
END;
$$;
