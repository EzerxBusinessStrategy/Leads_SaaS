-- Tenant API request logs for the company administrator.
-- Stores method, path, status, duration, actor, and time. Never stores tokens, bodies, or query strings.
-- Rollback: drop the list and write functions, then the table. Existing request rows are deleted.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29 with explicit authorization.

CREATE TABLE IF NOT EXISTS platform.tenant_api_request_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  method text NOT NULL,
  path text NOT NULL,
  status_code integer NOT NULL,
  duration_ms integer NOT NULL,
  CONSTRAINT tenant_api_request_logs_actor_check CHECK (char_length(btrim(actor)) BETWEEN 1 AND 160),
  CONSTRAINT tenant_api_request_logs_method_check CHECK (method IN ('GET', 'POST', 'PATCH', 'PUT', 'DELETE')),
  CONSTRAINT tenant_api_request_logs_path_check CHECK (
    path LIKE '/api/v1/tenant%'
    AND char_length(path) BETWEEN 14 AND 240
    AND position('?' IN path) = 0
  ),
  CONSTRAINT tenant_api_request_logs_status_check CHECK (status_code BETWEEN 100 AND 599),
  CONSTRAINT tenant_api_request_logs_duration_check CHECK (duration_ms BETWEEN 0 AND 600000)
);

CREATE INDEX IF NOT EXISTS tenant_api_request_logs_tenant_occurred_idx
  ON platform.tenant_api_request_logs (tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS tenant_api_request_logs_tenant_status_idx
  ON platform.tenant_api_request_logs (tenant_id, status_code, occurred_at DESC);

ALTER TABLE platform.tenant_api_request_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_api_request_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.tenant_api_request_logs FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.tenant_api_request_log_write(
  p_tenant_id uuid,
  p_actor text,
  p_method text,
  p_path text,
  p_status_code integer,
  p_duration_ms integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  clean_actor text := btrim(coalesce(p_actor, ''));
  clean_method text := upper(btrim(coalesce(p_method, '')));
  clean_path text := btrim(coalesce(p_path, ''));
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF char_length(clean_actor) < 1 OR char_length(clean_actor) > 160 THEN
    RAISE EXCEPTION 'invalid_api_log' USING ERRCODE = '22023';
  END IF;
  IF clean_method NOT IN ('GET', 'POST', 'PATCH', 'PUT', 'DELETE') THEN
    RAISE EXCEPTION 'invalid_api_log' USING ERRCODE = '22023';
  END IF;
  IF clean_path NOT LIKE '/api/v1/tenant%' OR char_length(clean_path) > 240 OR position('?' IN clean_path) > 0 THEN
    RAISE EXCEPTION 'invalid_api_log' USING ERRCODE = '22023';
  END IF;
  IF p_status_code IS NULL OR p_status_code < 100 OR p_status_code > 599 THEN
    RAISE EXCEPTION 'invalid_api_log' USING ERRCODE = '22023';
  END IF;
  IF p_duration_ms IS NULL OR p_duration_ms < 0 OR p_duration_ms > 600000 THEN
    RAISE EXCEPTION 'invalid_api_log' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.tenant_api_request_logs (
    tenant_id, actor, method, path, status_code, duration_ms
  ) VALUES (
    p_tenant_id, clean_actor, clean_method, clean_path, p_status_code, p_duration_ms
  );

  DELETE FROM platform.tenant_api_request_logs
  WHERE tenant_id = p_tenant_id
    AND occurred_at < now() - interval '14 days';

  DELETE FROM platform.tenant_api_request_logs
  WHERE id IN (
    SELECT id
    FROM platform.tenant_api_request_logs
    WHERE tenant_id = p_tenant_id
    ORDER BY occurred_at DESC, id DESC
    OFFSET 4000
  );

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_api_request_log_list(
  p_tenant_id uuid,
  p_search text DEFAULT NULL,
  p_actor text DEFAULT NULL,
  p_method text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_from date DEFAULT NULL,
  p_to date DEFAULT NULL,
  p_timezone text DEFAULT NULL,
  p_limit integer DEFAULT 25,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  clean_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  clean_offset integer := greatest(coalesce(p_offset, 0), 0);
  clean_search text := nullif(btrim(coalesce(p_search, '')), '');
  clean_actor text := nullif(btrim(coalesce(p_actor, '')), '');
  clean_method text := nullif(upper(btrim(coalesce(p_method, ''))), '');
  clean_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  tz text := 'UTC';
  from_at timestamptz;
  to_at timestamptz;
  total_count integer := 0;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF clean_search IS NOT NULL AND char_length(clean_search) > 80 THEN
    RAISE EXCEPTION 'invalid_api_log_filter' USING ERRCODE = '22023';
  END IF;
  IF clean_actor IS NOT NULL AND char_length(clean_actor) > 160 THEN
    RAISE EXCEPTION 'invalid_api_log_filter' USING ERRCODE = '22023';
  END IF;
  IF clean_method IS NOT NULL AND clean_method NOT IN ('GET', 'POST', 'PATCH', 'PUT', 'DELETE') THEN
    RAISE EXCEPTION 'invalid_api_log_filter' USING ERRCODE = '22023';
  END IF;
  IF clean_status IS NOT NULL AND clean_status NOT IN ('success', 'error', '4xx', '5xx')
     AND clean_status !~ '^[1-5][0-9][0-9]$' THEN
    RAISE EXCEPTION 'invalid_api_log_filter' USING ERRCODE = '22023';
  END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from > p_to THEN
    RAISE EXCEPTION 'invalid_api_log_filter' USING ERRCODE = '22023';
  END IF;
  IF p_timezone IS NOT NULL AND btrim(p_timezone) <> '' THEN
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = btrim(p_timezone)) THEN
      RAISE EXCEPTION 'invalid_api_log_filter' USING ERRCODE = '22023';
    END IF;
    tz := btrim(p_timezone);
  END IF;
  IF p_from IS NOT NULL THEN
    from_at := (p_from::timestamp AT TIME ZONE tz);
  END IF;
  IF p_to IS NOT NULL THEN
    to_at := ((p_to + 1)::timestamp AT TIME ZONE tz);
  END IF;

  SELECT count(*) INTO total_count
  FROM platform.tenant_api_request_logs AS logs
  WHERE logs.tenant_id = p_tenant_id
    AND (clean_actor IS NULL OR logs.actor = clean_actor)
    AND (clean_method IS NULL OR logs.method = clean_method)
    AND (from_at IS NULL OR logs.occurred_at >= from_at)
    AND (to_at IS NULL OR logs.occurred_at < to_at)
    AND (
      clean_search IS NULL
      OR strpos(lower(logs.actor), lower(clean_search)) > 0
      OR strpos(lower(logs.method), lower(clean_search)) > 0
      OR strpos(lower(logs.path), lower(clean_search)) > 0
      OR strpos(logs.status_code::text, clean_search) > 0
    )
    AND (
      clean_status IS NULL
      OR (clean_status = 'success' AND logs.status_code < 400)
      OR (clean_status = 'error' AND logs.status_code >= 400)
      OR (clean_status = '4xx' AND logs.status_code BETWEEN 400 AND 499)
      OR (clean_status = '5xx' AND logs.status_code BETWEEN 500 AND 599)
      OR (clean_status ~ '^[1-5][0-9][0-9]$' AND logs.status_code = clean_status::integer)
    );

  RETURN jsonb_build_object(
    'events', coalesce(
      (
        SELECT jsonb_agg(event_row ORDER BY event_row."occurredAt" DESC, event_row.id DESC)
        FROM (
          SELECT
            logs.id,
            logs.occurred_at AS "occurredAt",
            logs.actor,
            logs.method,
            logs.path,
            logs.status_code AS "statusCode",
            logs.duration_ms AS "durationMs"
          FROM platform.tenant_api_request_logs AS logs
          WHERE logs.tenant_id = p_tenant_id
            AND (clean_actor IS NULL OR logs.actor = clean_actor)
            AND (clean_method IS NULL OR logs.method = clean_method)
            AND (from_at IS NULL OR logs.occurred_at >= from_at)
            AND (to_at IS NULL OR logs.occurred_at < to_at)
            AND (
              clean_search IS NULL
              OR strpos(lower(logs.actor), lower(clean_search)) > 0
              OR strpos(lower(logs.method), lower(clean_search)) > 0
              OR strpos(lower(logs.path), lower(clean_search)) > 0
              OR strpos(logs.status_code::text, clean_search) > 0
            )
            AND (
              clean_status IS NULL
              OR (clean_status = 'success' AND logs.status_code < 400)
              OR (clean_status = 'error' AND logs.status_code >= 400)
              OR (clean_status = '4xx' AND logs.status_code BETWEEN 400 AND 499)
              OR (clean_status = '5xx' AND logs.status_code BETWEEN 500 AND 599)
              OR (clean_status ~ '^[1-5][0-9][0-9]$' AND logs.status_code = clean_status::integer)
            )
          ORDER BY logs.occurred_at DESC, logs.id DESC
          LIMIT clean_limit
          OFFSET clean_offset
        ) AS event_row
      ),
      '[]'::jsonb
    ),
    'total', total_count,
    'limit', clean_limit,
    'offset', clean_offset,
    'actors', coalesce(
      (
        SELECT jsonb_agg(actor_row.actor ORDER BY actor_row.actor)
        FROM (
          SELECT DISTINCT logs.actor
          FROM platform.tenant_api_request_logs AS logs
          WHERE logs.tenant_id = p_tenant_id
        ) AS actor_row
      ),
      '[]'::jsonb
    ),
    'methods', coalesce(
      (
        SELECT jsonb_agg(method_row.method ORDER BY method_row.method)
        FROM (
          SELECT DISTINCT logs.method
          FROM platform.tenant_api_request_logs AS logs
          WHERE logs.tenant_id = p_tenant_id
        ) AS method_row
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.default_tenant_feature_paths()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT ARRAY[
    '/dashboard', '/leads', '/leads/mine', '/leads/follow-ups', '/leads/pipeline', '/leads/recycle-bin',
    '/lead-journey', '/customers/accounts', '/customers/contacts', '/customers/catalog',
    '/sales-documents/introductions', '/sales-documents/quotations', '/sales-documents/proforma-invoices',
    '/sales-documents/tax-invoices/generate', '/sales-documents/tax-invoices', '/sales-documents/credit-notes',
    '/finance/payments', '/finance/outstanding', '/finance/receipts',
    '/operations/e-invoice/generate', '/operations/e-invoice', '/operations/e-waybill/generate',
    '/operations/e-waybill', '/operations/delivery-challans', '/operations/order-tracking',
    '/reports/leads', '/reports/sales', '/reports/payments', '/reports/customers', '/reports/geography',
    '/global-search', '/admin/users', '/admin/logs', '/admin/logs/api', '/admin/signatures',
    '/settings/organization', '/settings/appearance', '/settings/modules', '/settings/workflows',
    '/settings/templates', '/settings/integrations', '/settings/profile', '/support', '/complaints'
  ]::text[];
$$;

UPDATE platform.tenant_entitlements
SET feature_paths = feature_paths || ARRAY['/admin/logs/api']
WHERE '/admin/logs' = ANY (feature_paths)
  AND NOT ('/admin/logs/api' = ANY (feature_paths));

REVOKE ALL ON FUNCTION public.tenant_api_request_log_write(uuid, text, text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_api_request_log_list(uuid, text, text, text, text, date, date, text, integer, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_api_request_logs FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_api_request_log_write(uuid, text, text, text, integer, integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_api_request_log_list(uuid, text, text, text, text, date, date, text, integer, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.tenant_api_request_logs FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_api_request_log_write(uuid, text, text, text, integer, integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_api_request_log_list(uuid, text, text, text, text, date, date, text, integer, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_api_request_log_write(uuid, text, text, text, integer, integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_api_request_log_list(uuid, text, text, text, text, date, date, text, integer, integer) TO service_role';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
