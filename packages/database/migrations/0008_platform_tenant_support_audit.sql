-- Store per-tenant support tickets and immutable platform audit events.
-- Rollback: drop the functions and triggers, then platform.audit_events and platform.support_tickets.
-- Deployment: not applied. Remote execution requires explicit authorization.
-- Independent of 0005, 0006, and 0007.

CREATE TABLE IF NOT EXISTS platform.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  priority text NOT NULL DEFAULT 'normal',
  requester_name text NOT NULL,
  requester_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_tickets_subject_check CHECK (char_length(btrim(subject)) BETWEEN 1 AND 160),
  CONSTRAINT support_tickets_status_check CHECK (status IN ('open', 'waiting', 'resolved', 'closed')),
  CONSTRAINT support_tickets_priority_check CHECK (priority IN ('low', 'normal', 'high')),
  CONSTRAINT support_tickets_email_check CHECK (requester_email = lower(requester_email))
);

CREATE INDEX IF NOT EXISTS support_tickets_tenant_created_idx
  ON platform.support_tickets (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS platform.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  detail text NOT NULL,
  CONSTRAINT audit_events_actor_check CHECK (char_length(btrim(actor)) BETWEEN 1 AND 160),
  CONSTRAINT audit_events_action_check CHECK (char_length(btrim(action)) BETWEEN 1 AND 80),
  CONSTRAINT audit_events_target_check CHECK (char_length(btrim(target)) BETWEEN 1 AND 160),
  CONSTRAINT audit_events_detail_check CHECK (char_length(btrim(detail)) BETWEEN 1 AND 400)
);

CREATE INDEX IF NOT EXISTS audit_events_tenant_occurred_idx
  ON platform.audit_events (tenant_id, occurred_at DESC);

ALTER TABLE platform.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.support_tickets FORCE ROW LEVEL SECURITY;
ALTER TABLE platform.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.audit_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.support_tickets FROM PUBLIC;
REVOKE ALL ON platform.audit_events FROM PUBLIC;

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
  IF target_tenant IS NULL
    OR clean_actor IS NULL OR char_length(clean_actor) < 1 OR char_length(clean_actor) > 160
    OR clean_action IS NULL OR char_length(clean_action) < 1 OR char_length(clean_action) > 80
    OR clean_target IS NULL OR char_length(clean_target) < 1 OR char_length(clean_target) > 160
    OR clean_detail IS NULL OR char_length(clean_detail) < 1 OR char_length(clean_detail) > 400
  THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = target_tenant) THEN
    RETURN NULL;
  END IF;

  INSERT INTO platform.audit_events (tenant_id, occurred_at, actor, action, target, detail)
  VALUES (target_tenant, coalesce(occurred, now()), clean_actor, clean_action, clean_target, clean_detail)
  RETURNING id INTO event_id;
  RETURN event_id;
END;
$$;

CREATE OR REPLACE FUNCTION platform.audit_tenant_registered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  PERFORM platform.record_audit_event(
    NEW.id,
    'System',
    'Tenant registered',
    NEW.slug,
    NEW.name || ' was registered on the ' || NEW.plan_name || ' plan.',
    NEW.created_at
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION platform.audit_tenant_admin_created()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  PERFORM platform.record_audit_event(
    NEW.tenant_id,
    'System',
    'Tenant administrator created',
    NEW.email,
    NEW.name || ' was created as the tenant administrator.',
    NEW.created_at
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_audit_after_insert ON platform.tenants;
CREATE TRIGGER tenants_audit_after_insert
AFTER INSERT ON platform.tenants
FOR EACH ROW
EXECUTE FUNCTION platform.audit_tenant_registered();

DROP TRIGGER IF EXISTS tenant_admins_audit_after_insert ON platform.tenant_admins;
CREATE TRIGGER tenant_admins_audit_after_insert
AFTER INSERT ON platform.tenant_admins
FOR EACH ROW
EXECUTE FUNCTION platform.audit_tenant_admin_created();

INSERT INTO platform.audit_events (tenant_id, occurred_at, actor, action, target, detail)
SELECT
  tenants.id,
  tenants.created_at,
  'System',
  'Tenant registered',
  tenants.slug,
  tenants.name || ' was registered on the ' || tenants.plan_name || ' plan.'
FROM platform.tenants AS tenants
WHERE NOT EXISTS (
  SELECT 1
  FROM platform.audit_events AS events
  WHERE events.tenant_id = tenants.id AND events.action = 'Tenant registered'
);

INSERT INTO platform.audit_events (tenant_id, occurred_at, actor, action, target, detail)
SELECT
  admins.tenant_id,
  admins.created_at,
  'System',
  'Tenant administrator created',
  admins.email,
  admins.name || ' was created as the tenant administrator.'
FROM platform.tenant_admins AS admins
WHERE NOT EXISTS (
  SELECT 1
  FROM platform.audit_events AS events
  WHERE events.tenant_id = admins.tenant_id AND events.action = 'Tenant administrator created'
);

CREATE OR REPLACE FUNCTION public.platform_list_tenant_support(tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
BEGIN
  IF tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'tenantId', tenant_row.id,
    'name', tenant_row.name,
    'slug', tenant_row.slug,
    'tickets', coalesce(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', tickets.id,
            'subject', tickets.subject,
            'status', tickets.status,
            'priority', tickets.priority,
            'requesterName', tickets.requester_name,
            'requesterEmail', tickets.requester_email,
            'createdAt', tickets.created_at,
            'updatedAt', tickets.updated_at
          )
          ORDER BY tickets.created_at DESC
        )
        FROM platform.support_tickets AS tickets
        WHERE tickets.tenant_id = tenant_row.id
      ),
      '[]'::jsonb
    )
  );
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

CREATE OR REPLACE FUNCTION public.platform_record_tenant_audit(
  tenant_id uuid,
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
  RETURN platform.record_audit_event(tenant_id, actor, action, target, detail, now());
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_tenant_support(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_record_tenant_audit(uuid, text, text, text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.support_tickets FROM anon';
    EXECUTE 'REVOKE ALL ON platform.audit_events FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_support(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_audit(uuid, text, text, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.support_tickets FROM authenticated';
    EXECUTE 'REVOKE ALL ON platform.audit_events FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_support(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_record_tenant_audit(uuid, text, text, text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_support(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_audit(uuid, integer, integer) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_record_tenant_audit(uuid, text, text, text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
