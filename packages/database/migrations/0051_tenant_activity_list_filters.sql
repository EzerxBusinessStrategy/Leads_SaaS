-- Filter and page company activity logs for the tenant administrator.
-- Replaces tenant_activity_list(uuid), which returned only the newest 100 events.
-- Rollback: drop the new function and helper, then restore tenant_activity_list(uuid) from 0050.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29 with explicit authorization.

CREATE OR REPLACE FUNCTION platform.tenant_activity_module(p_action text, p_target text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = platform, pg_temp
AS $$
  SELECT CASE
    WHEN haystack LIKE '%signature%' OR haystack LIKE '%user%' OR haystack LIKE '%access%' THEN 'Admin'
    WHEN haystack LIKE '%lead%' OR haystack LIKE '%outreach%' THEN 'Leads'
    WHEN haystack LIKE '%customer%' OR haystack LIKE '%catalog%' OR haystack LIKE '%contact%' THEN 'Customers'
    WHEN haystack LIKE '%quotation%' OR haystack LIKE '%proforma%' OR haystack LIKE '%invoice%' OR haystack LIKE '%credit%' THEN 'Sales documents'
    WHEN haystack LIKE '%payment%' OR haystack LIKE '%receipt%' THEN 'Finance'
    WHEN haystack LIKE '%challan%' OR haystack LIKE '%order%' OR haystack LIKE '%waybill%' THEN 'Operations'
    WHEN haystack LIKE '%support%' OR haystack LIKE '%ticket%' THEN 'Support'
    ELSE 'Workspace'
  END
  FROM (SELECT lower(coalesce(p_action, '') || ' ' || coalesce(p_target, '')) AS haystack) AS source;
$$;

DROP FUNCTION IF EXISTS public.tenant_activity_list(uuid);

CREATE OR REPLACE FUNCTION public.tenant_activity_list(
  p_tenant_id uuid,
  p_search text DEFAULT NULL,
  p_actor text DEFAULT NULL,
  p_module text DEFAULT NULL,
  p_action text DEFAULT NULL,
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
  clean_module text := nullif(btrim(coalesce(p_module, '')), '');
  clean_action text := nullif(btrim(coalesce(p_action, '')), '');
  tz text := 'UTC';
  from_at timestamptz;
  to_at timestamptz;
  total_count integer := 0;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF clean_search IS NOT NULL AND char_length(clean_search) > 80 THEN
    RAISE EXCEPTION 'invalid_activity_filter' USING ERRCODE = '22023';
  END IF;
  IF clean_actor IS NOT NULL AND char_length(clean_actor) > 160 THEN
    RAISE EXCEPTION 'invalid_activity_filter' USING ERRCODE = '22023';
  END IF;
  IF clean_action IS NOT NULL AND char_length(clean_action) > 80 THEN
    RAISE EXCEPTION 'invalid_activity_filter' USING ERRCODE = '22023';
  END IF;
  IF clean_module IS NOT NULL AND clean_module NOT IN (
    'Admin', 'Leads', 'Customers', 'Sales documents', 'Finance', 'Operations', 'Support', 'Workspace'
  ) THEN
    RAISE EXCEPTION 'invalid_activity_filter' USING ERRCODE = '22023';
  END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from > p_to THEN
    RAISE EXCEPTION 'invalid_activity_filter' USING ERRCODE = '22023';
  END IF;
  IF p_timezone IS NOT NULL AND btrim(p_timezone) <> '' THEN
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = btrim(p_timezone)) THEN
      RAISE EXCEPTION 'invalid_activity_filter' USING ERRCODE = '22023';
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
  FROM platform.audit_events AS events
  WHERE events.tenant_id = p_tenant_id
    AND (clean_actor IS NULL OR events.actor = clean_actor)
    AND (clean_action IS NULL OR events.action = clean_action)
    AND (clean_module IS NULL OR platform.tenant_activity_module(events.action, events.target) = clean_module)
    AND (from_at IS NULL OR events.occurred_at >= from_at)
    AND (to_at IS NULL OR events.occurred_at < to_at)
    AND (
      clean_search IS NULL
      OR strpos(lower(events.actor), lower(clean_search)) > 0
      OR strpos(lower(events.action), lower(clean_search)) > 0
      OR strpos(lower(events.target), lower(clean_search)) > 0
      OR strpos(lower(events.detail), lower(clean_search)) > 0
      OR strpos(lower(platform.tenant_activity_module(events.action, events.target)), lower(clean_search)) > 0
    );

  RETURN jsonb_build_object(
    'events', coalesce(
      (
        SELECT jsonb_agg(event_row ORDER BY event_row."occurredAt" DESC, event_row.id DESC)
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
            AND (clean_actor IS NULL OR events.actor = clean_actor)
            AND (clean_action IS NULL OR events.action = clean_action)
            AND (clean_module IS NULL OR platform.tenant_activity_module(events.action, events.target) = clean_module)
            AND (from_at IS NULL OR events.occurred_at >= from_at)
            AND (to_at IS NULL OR events.occurred_at < to_at)
            AND (
              clean_search IS NULL
              OR strpos(lower(events.actor), lower(clean_search)) > 0
              OR strpos(lower(events.action), lower(clean_search)) > 0
              OR strpos(lower(events.target), lower(clean_search)) > 0
              OR strpos(lower(events.detail), lower(clean_search)) > 0
              OR strpos(lower(platform.tenant_activity_module(events.action, events.target)), lower(clean_search)) > 0
            )
          ORDER BY events.occurred_at DESC, events.id DESC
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
          SELECT DISTINCT events.actor
          FROM platform.audit_events AS events
          WHERE events.tenant_id = p_tenant_id
        ) AS actor_row
      ),
      '[]'::jsonb
    ),
    'actions', coalesce(
      (
        SELECT jsonb_agg(action_row.action ORDER BY action_row.action)
        FROM (
          SELECT DISTINCT events.action
          FROM platform.audit_events AS events
          WHERE events.tenant_id = p_tenant_id
        ) AS action_row
      ),
      '[]'::jsonb
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION platform.tenant_activity_module(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_activity_list(uuid, text, text, text, text, date, date, text, integer, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION platform.tenant_activity_module(text, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_activity_list(uuid, text, text, text, text, date, date, text, integer, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION platform.tenant_activity_module(text, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_activity_list(uuid, text, text, text, text, date, date, text, integer, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_activity_list(uuid, text, text, text, text, date, date, text, integer, integer) TO service_role';
  END IF;
END;
$$;
