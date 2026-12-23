-- Super Admin platform audit directory.
-- Adds operator event codes, allows platform-scoped events, and lists immutable audit history.
-- Rollback: delete platform-scoped rows, restore tenant_id NOT NULL, drop the new functions,
-- then drop event_code and the code sequence.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa. Independent of 0024 administrator tables.

CREATE SEQUENCE IF NOT EXISTS platform.audit_event_code_seq;
REVOKE ALL ON SEQUENCE platform.audit_event_code_seq FROM PUBLIC;

ALTER TABLE platform.audit_events
  ALTER COLUMN tenant_id DROP NOT NULL;

ALTER TABLE platform.audit_events
  ADD COLUMN IF NOT EXISTS event_code text;

WITH numbered AS (
  SELECT
    id,
    row_number() OVER (ORDER BY occurred_at ASC, id ASC) AS sequence_number
  FROM platform.audit_events
  WHERE event_code IS NULL OR btrim(event_code) = ''
)
UPDATE platform.audit_events AS events
SET event_code = 'EVT-' || lpad(numbered.sequence_number::text, 6, '0')
FROM numbered
WHERE events.id = numbered.id;

ALTER TABLE platform.audit_events
  ALTER COLUMN event_code SET NOT NULL;

DO $$
DECLARE
  max_code integer;
BEGIN
  SELECT coalesce(max(substring(event_code FROM 5)::integer), 0)
  INTO max_code
  FROM platform.audit_events
  WHERE event_code ~ '^EVT-[0-9]{6}$';
  IF max_code > 0 THEN
    PERFORM setval('platform.audit_event_code_seq', max_code, true);
  ELSE
    PERFORM setval('platform.audit_event_code_seq', 1, false);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'audit_events_code_key'
  ) THEN
    ALTER TABLE platform.audit_events
      ADD CONSTRAINT audit_events_code_key UNIQUE (event_code);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'audit_events_code_check'
  ) THEN
    ALTER TABLE platform.audit_events
      ADD CONSTRAINT audit_events_code_check CHECK (event_code ~ '^EVT-[0-9]{6}$');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS audit_events_occurred_idx
  ON platform.audit_events (occurred_at DESC, id DESC);

CREATE OR REPLACE FUNCTION platform.next_audit_event_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN 'EVT-' || lpad(nextval('platform.audit_event_code_seq')::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION platform.assign_audit_event_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF NEW.event_code IS NULL OR btrim(NEW.event_code) = '' THEN
    NEW.event_code := platform.next_audit_event_code();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_events_assign_code ON platform.audit_events;
CREATE TRIGGER audit_events_assign_code
BEFORE INSERT ON platform.audit_events
FOR EACH ROW
EXECUTE FUNCTION platform.assign_audit_event_code();

CREATE OR REPLACE FUNCTION platform.record_audit_event(
  target_tenant uuid,
  actor_name text,
  action_name text,
  target_name text,
  detail_text text,
  occurred timestamptz DEFAULT now()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  event_id uuid;
  clean_actor text := btrim(actor_name);
  clean_action text := btrim(action_name);
  clean_target text := btrim(target_name);
  clean_detail text := btrim(detail_text);
BEGIN
  IF clean_actor IS NULL OR char_length(clean_actor) < 1 OR char_length(clean_actor) > 160
    OR clean_action IS NULL OR char_length(clean_action) < 1 OR char_length(clean_action) > 80
    OR clean_target IS NULL OR char_length(clean_target) < 1 OR char_length(clean_target) > 160
    OR clean_detail IS NULL OR char_length(clean_detail) < 1 OR char_length(clean_detail) > 400
  THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF target_tenant IS NOT NULL AND NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = target_tenant) THEN
    RETURN NULL;
  END IF;

  INSERT INTO platform.audit_events (tenant_id, occurred_at, actor, action, target, detail)
  VALUES (target_tenant, coalesce(occurred, now()), clean_actor, clean_action, clean_target, clean_detail)
  RETURNING id INTO event_id;
  RETURN event_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_tenant_audit(
  tenant_id uuid,
  page integer,
  page_size integer
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  clean_page integer := greatest(coalesce(page, 1), 1);
  clean_size integer := least(greatest(coalesce(page_size, 10), 1), 50);
  total_count integer;
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO total_count
  FROM platform.audit_events AS events
  WHERE events.tenant_id = tenant_row.id;

  RETURN jsonb_build_object(
    'tenantId', tenant_row.id,
    'name', tenant_row.name,
    'slug', tenant_row.slug,
    'page', clean_page,
    'pageSize', clean_size,
    'total', total_count,
    'totalPages', CASE WHEN total_count = 0 THEN 0 ELSE ceil(total_count::numeric / clean_size)::integer END,
    'events', coalesce(
      (
        SELECT jsonb_agg(to_jsonb(event_row) ORDER BY event_row."occurredAt" DESC, event_row.id DESC)
        FROM (
          SELECT
            events.id,
            events.event_code AS "eventCode",
            events.occurred_at AS "occurredAt",
            events.actor,
            events.action,
            events.target,
            events.detail
          FROM platform.audit_events AS events
          WHERE events.tenant_id = tenant_row.id
          ORDER BY events.occurred_at DESC, events.id DESC
          OFFSET (clean_page - 1) * clean_size
          LIMIT clean_size
        ) AS event_row
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_audit_events(result_limit integer DEFAULT 2000)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  clean_limit integer := least(greatest(coalesce(result_limit, 2000), 1), 2000);
  total_count integer;
BEGIN
  SELECT count(*) INTO total_count FROM platform.audit_events;

  RETURN jsonb_build_object(
    'limit', clean_limit,
    'total', total_count,
    'events', coalesce(
      (
        SELECT jsonb_agg(to_jsonb(event_row) ORDER BY event_row."occurredAt" DESC, event_row."recordId" DESC)
        FROM (
          SELECT
            coalesce(events.event_code, events.id::text) AS id,
            events.id AS "recordId",
            events.occurred_at AS "occurredAt",
            events.actor,
            events.action,
            events.target,
            events.detail,
            events.tenant_id AS "tenantId",
            tenants.tenant_code AS "tenantCode",
            coalesce(tenants.name, 'Platform') AS company
          FROM platform.audit_events AS events
          LEFT JOIN platform.tenants AS tenants ON tenants.id = events.tenant_id
          ORDER BY events.occurred_at DESC, events.id DESC
          LIMIT clean_limit
        ) AS event_row
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_record_platform_audit(
  actor text,
  action text,
  target text,
  detail text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN platform.record_audit_event(NULL, actor, action, target, detail, now());
END;
$$;

REVOKE ALL ON FUNCTION platform.next_audit_event_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.assign_audit_event_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_audit_events(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_platform_audit(text, text, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.audit_events FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_audit_events(integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_platform_audit(text, text, text, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.audit_events FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_audit_events(integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_platform_audit(text, text, text, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_audit_events(integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_platform_audit(text, text, text, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
