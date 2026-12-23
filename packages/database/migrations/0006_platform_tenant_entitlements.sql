-- Store per-tenant workspace module and page grants.
-- Rollback: drop the trigger and functions, then platform.tenant_entitlements.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Independent of 0005 so tenant creation keeps the currently deployed create signature.

CREATE TABLE IF NOT EXISTS platform.tenant_entitlements (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  module_ids text[] NOT NULL,
  feature_paths text[] NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CONSTRAINT tenant_entitlements_modules_check CHECK (cardinality(module_ids) >= 2),
  CONSTRAINT tenant_entitlements_features_check CHECK (cardinality(feature_paths) >= 2)
);

ALTER TABLE platform.tenant_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_entitlements FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.tenant_entitlements FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.default_tenant_module_ids()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT ARRAY[
    'dashboard',
    'leads',
    'customers',
    'sales-documents',
    'finance',
    'operations',
    'reports',
    'settings',
    'profile'
  ]::text[];
$$;

CREATE OR REPLACE FUNCTION platform.default_tenant_feature_paths()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT ARRAY[
    '/dashboard',
    '/leads',
    '/leads/mine',
    '/leads/follow-ups',
    '/leads/pipeline',
    '/leads/recycle-bin',
    '/lead-journey',
    '/customers/accounts',
    '/customers/contacts',
    '/customers/catalog',
    '/sales-documents/introductions',
    '/sales-documents/quotations',
    '/sales-documents/proforma-invoices',
    '/sales-documents/tax-invoices/generate',
    '/sales-documents/tax-invoices',
    '/sales-documents/credit-notes',
    '/finance/payments',
    '/finance/outstanding',
    '/finance/receipts',
    '/operations/e-invoice/generate',
    '/operations/e-invoice',
    '/operations/e-waybill/generate',
    '/operations/e-waybill',
    '/operations/delivery-challans',
    '/operations/order-tracking',
    '/reports/leads',
    '/reports/sales',
    '/reports/payments',
    '/reports/customers',
    '/reports/geography',
    '/global-search',
    '/admin/users',
    '/admin/logs',
    '/admin/signatures',
    '/settings/organization',
    '/settings/appearance',
    '/settings/modules',
    '/settings/workflows',
    '/settings/templates',
    '/settings/integrations',
    '/settings/profile'
  ]::text[];
$$;

CREATE OR REPLACE FUNCTION platform.ensure_tenant_entitlements()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  INSERT INTO platform.tenant_entitlements (tenant_id, module_ids, feature_paths)
  VALUES (NEW.id, platform.default_tenant_module_ids(), platform.default_tenant_feature_paths())
  ON CONFLICT (tenant_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_entitlements_after_insert ON platform.tenants;
CREATE TRIGGER tenants_entitlements_after_insert
AFTER INSERT ON platform.tenants
FOR EACH ROW
EXECUTE FUNCTION platform.ensure_tenant_entitlements();

INSERT INTO platform.tenant_entitlements (tenant_id, module_ids, feature_paths)
SELECT tenants.id, platform.default_tenant_module_ids(), platform.default_tenant_feature_paths()
FROM platform.tenants
ON CONFLICT (tenant_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.platform_get_tenant_entitlements(tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  grant_row platform.tenant_entitlements%ROWTYPE;
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO tenant_row FROM platform.tenants WHERE id = tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO grant_row FROM platform.tenant_entitlements WHERE platform.tenant_entitlements.tenant_id = tenant_row.id;
  RETURN jsonb_build_object(
    'tenantId', tenant_row.id,
    'slug', tenant_row.slug,
    'moduleIds', coalesce(grant_row.module_ids, platform.default_tenant_module_ids()),
    'featurePaths', coalesce(grant_row.feature_paths, platform.default_tenant_feature_paths())
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_tenant_entitlements(
  tenant_id uuid,
  module_ids text[],
  feature_paths text[],
  updated_by uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  clean_modules text[];
  clean_paths text[];
BEGIN
  IF tenant_id IS NULL OR module_ids IS NULL OR feature_paths IS NULL OR updated_by IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO tenant_row FROM platform.tenants WHERE id = tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(array_agg(DISTINCT module_id), ARRAY[]::text[])
  INTO clean_modules
  FROM unnest(module_ids) AS module_id
  WHERE module_id = ANY (ARRAY[
    'dashboard',
    'leads',
    'customers',
    'sales-documents',
    'finance',
    'operations',
    'serials-warranty',
    'reports',
    'settings',
    'profile'
  ]);

  IF cardinality(clean_modules) <> cardinality(ARRAY(SELECT DISTINCT unnest(module_ids))) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  IF NOT ('dashboard' = ANY (clean_modules)) THEN
    clean_modules := array_prepend('dashboard', clean_modules);
  END IF;
  IF NOT ('profile' = ANY (clean_modules)) THEN
    clean_modules := array_append(clean_modules, 'profile');
  END IF;

  SELECT coalesce(array_agg(DISTINCT feature_path), ARRAY[]::text[])
  INTO clean_paths
  FROM unnest(feature_paths) AS feature_path
  WHERE feature_path = ANY (platform.default_tenant_feature_paths() || ARRAY['/operations/warranty']);

  IF cardinality(clean_paths) <> cardinality(ARRAY(SELECT DISTINCT unnest(feature_paths))) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  IF NOT ('/dashboard' = ANY (clean_paths)) THEN
    clean_paths := array_prepend('/dashboard', clean_paths);
  END IF;
  IF NOT ('/settings/profile' = ANY (clean_paths)) THEN
    clean_paths := array_append(clean_paths, '/settings/profile');
  END IF;

  INSERT INTO platform.tenant_entitlements (tenant_id, module_ids, feature_paths, updated_at, updated_by)
  VALUES (tenant_row.id, clean_modules, clean_paths, now(), updated_by)
  ON CONFLICT (tenant_id) DO UPDATE
  SET module_ids = EXCLUDED.module_ids,
      feature_paths = EXCLUDED.feature_paths,
      updated_at = now(),
      updated_by = EXCLUDED.updated_by;

  RETURN jsonb_build_object(
    'tenantId', tenant_row.id,
    'slug', tenant_row.slug,
    'moduleIds', clean_modules,
    'featurePaths', clean_paths
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_get_tenant_entitlements(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_tenant_entitlements(uuid, text[], text[], uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_entitlements FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_tenant_entitlements(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_tenant_entitlements(uuid, text[], text[], uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_entitlements FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_tenant_entitlements(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_tenant_entitlements(uuid, text[], text[], uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_tenant_entitlements(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_tenant_entitlements(uuid, text[], text[], uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
