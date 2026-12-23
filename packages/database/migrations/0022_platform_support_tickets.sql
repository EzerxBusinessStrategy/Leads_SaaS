-- Super Admin support ticket queue on the existing platform.support_tickets table.
-- Adds operator codes, request details, assignment, and an append-only event history.
-- Does not copy tenant business records. No impersonation or support-access grants.
-- Rollback: drop the new functions and platform.support_ticket_events, then drop the added columns.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE SEQUENCE IF NOT EXISTS platform.support_ticket_code_seq;
REVOKE ALL ON SEQUENCE platform.support_ticket_code_seq FROM PUBLIC;

ALTER TABLE platform.support_tickets
  ADD COLUMN IF NOT EXISTS ticket_code text,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Other',
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS assignee text NOT NULL DEFAULT 'Unassigned',
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

UPDATE platform.support_tickets
SET ticket_code = 'TKT-' || lpad(nextval('platform.support_ticket_code_seq')::text, 6, '0')
WHERE ticket_code IS NULL OR btrim(ticket_code) = '';

UPDATE platform.support_tickets
SET description = subject
WHERE btrim(description) = '';

ALTER TABLE platform.support_tickets
  ALTER COLUMN ticket_code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_ticket_code_key'
  ) THEN
    ALTER TABLE platform.support_tickets
      ADD CONSTRAINT support_tickets_ticket_code_key UNIQUE (ticket_code);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_tenant_id_id_key'
  ) THEN
    ALTER TABLE platform.support_tickets
      ADD CONSTRAINT support_tickets_tenant_id_id_key UNIQUE (tenant_id, id);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_ticket_code_check'
  ) THEN
    ALTER TABLE platform.support_tickets
      ADD CONSTRAINT support_tickets_ticket_code_check CHECK (ticket_code ~ '^TKT-[0-9]{6}$');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_category_check'
  ) THEN
    ALTER TABLE platform.support_tickets
      ADD CONSTRAINT support_tickets_category_check CHECK (
        category IN ('Billing', 'Onboarding', 'Access', 'Technical', 'Other')
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_description_check'
  ) THEN
    ALTER TABLE platform.support_tickets
      ADD CONSTRAINT support_tickets_description_check CHECK (
        char_length(btrim(description)) BETWEEN 1 AND 2000
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'support_tickets_assignee_check'
  ) THEN
    ALTER TABLE platform.support_tickets
      ADD CONSTRAINT support_tickets_assignee_check CHECK (
        char_length(btrim(assignee)) BETWEEN 1 AND 80
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS support_tickets_status_updated_idx
  ON platform.support_tickets (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS platform.support_ticket_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  ticket_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL,
  CONSTRAINT support_ticket_events_actor_check CHECK (char_length(btrim(actor)) BETWEEN 1 AND 160),
  CONSTRAINT support_ticket_events_action_check CHECK (char_length(btrim(action)) BETWEEN 1 AND 80),
  CONSTRAINT support_ticket_events_detail_check CHECK (char_length(btrim(detail)) BETWEEN 1 AND 400),
  CONSTRAINT support_ticket_events_ticket_fk
    FOREIGN KEY (tenant_id, ticket_id)
    REFERENCES platform.support_tickets (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS support_ticket_events_ticket_occurred_idx
  ON platform.support_ticket_events (ticket_id, occurred_at DESC);

ALTER TABLE platform.support_ticket_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.support_ticket_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.support_ticket_events FROM PUBLIC;

INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, occurred_at, actor, action, detail)
SELECT tickets.tenant_id, tickets.id, tickets.created_at, tickets.requester_name, 'Ticket opened', tickets.subject
FROM platform.support_tickets AS tickets
WHERE NOT EXISTS (
  SELECT 1
  FROM platform.support_ticket_events AS events
  WHERE events.ticket_id = tickets.id
);

CREATE OR REPLACE FUNCTION platform.next_support_ticket_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN 'TKT-' || lpad(nextval('platform.support_ticket_code_seq')::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION platform.support_ticket_payload(target_ticket uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  ticket_row platform.support_tickets%ROWTYPE;
  tenant_row platform.tenants%ROWTYPE;
BEGIN
  SELECT * INTO ticket_row FROM platform.support_tickets WHERE id = target_ticket;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = ticket_row.tenant_id;
  RETURN jsonb_build_object(
    'id', ticket_row.ticket_code,
    'recordId', ticket_row.id,
    'tenantId', ticket_row.tenant_id,
    'tenantCode', coalesce(tenant_row.tenant_code, tenant_row.id::text),
    'company', tenant_row.name,
    'slug', tenant_row.slug,
    'subject', ticket_row.subject,
    'description', ticket_row.description,
    'category', ticket_row.category,
    'status', ticket_row.status,
    'priority', ticket_row.priority,
    'requesterName', ticket_row.requester_name,
    'requesterEmail', ticket_row.requester_email,
    'assignee', ticket_row.assignee,
    'createdAt', ticket_row.created_at,
    'updatedAt', ticket_row.updated_at,
    'closedAt', ticket_row.closed_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.find_support_ticket(ticket_key text)
RETURNS platform.support_tickets
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  ticket_row platform.support_tickets%ROWTYPE;
BEGIN
  IF ticket_key IS NULL OR btrim(ticket_key) = '' THEN
    RETURN NULL;
  END IF;
  SELECT * INTO ticket_row
  FROM platform.support_tickets
  WHERE ticket_code = btrim(ticket_key)
     OR id::text = btrim(ticket_key);
  RETURN ticket_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_support_tickets()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN coalesce(
    (
      SELECT jsonb_agg(platform.support_ticket_payload(tickets.id) ORDER BY tickets.updated_at DESC)
      FROM platform.support_tickets AS tickets
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_support_ticket(ticket_key text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  ticket_row platform.support_tickets%ROWTYPE;
BEGIN
  ticket_row := platform.find_support_ticket(ticket_key);
  IF ticket_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN platform.support_ticket_payload(ticket_row.id) || jsonb_build_object(
    'events', coalesce(
      (
        SELECT jsonb_agg(jsonb_build_object(
          'id', events.id,
          'occurredAt', events.occurred_at,
          'actor', events.actor,
          'action', events.action,
          'detail', events.detail
        ) ORDER BY events.occurred_at DESC, events.id DESC)
        FROM platform.support_ticket_events AS events
        WHERE events.ticket_id = ticket_row.id
          AND events.tenant_id = ticket_row.tenant_id
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_create_support_ticket(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  target_tenant uuid;
  tenant_row platform.tenants%ROWTYPE;
  ticket_row platform.support_tickets%ROWTYPE;
  next_subject text;
  next_description text;
  next_category text;
  next_priority text;
  next_requester text;
  next_email text;
  next_actor text;
BEGIN
  target_tenant := nullif(payload ->> 'tenantId', '')::uuid;
  next_subject := btrim(coalesce(payload ->> 'subject', ''));
  next_description := btrim(coalesce(payload ->> 'description', ''));
  next_category := coalesce(nullif(btrim(payload ->> 'category'), ''), 'Other');
  next_priority := coalesce(nullif(btrim(payload ->> 'priority'), ''), 'normal');
  next_requester := btrim(coalesce(payload ->> 'requesterName', ''));
  next_email := lower(btrim(coalesce(payload ->> 'requesterEmail', '')));
  next_actor := btrim(coalesce(nullif(payload ->> 'actor', ''), 'Super Admin'));

  IF target_tenant IS NULL
     OR char_length(next_subject) < 1 OR char_length(next_subject) > 160
     OR char_length(next_description) < 1 OR char_length(next_description) > 2000
     OR next_category NOT IN ('Billing', 'Onboarding', 'Access', 'Technical', 'Other')
     OR next_priority NOT IN ('low', 'normal', 'high')
     OR char_length(next_requester) < 1 OR char_length(next_requester) > 160
     OR next_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     OR char_length(next_actor) < 1 OR char_length(next_actor) > 160 THEN
    RAISE EXCEPTION 'invalid_ticket' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO tenant_row FROM platform.tenants WHERE id = target_tenant;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.support_tickets (
    tenant_id, ticket_code, subject, description, category, status, priority,
    requester_name, requester_email, assignee
  ) VALUES (
    tenant_row.id,
    platform.next_support_ticket_code(),
    next_subject,
    next_description,
    next_category,
    'open',
    next_priority,
    next_requester,
    next_email,
    'Unassigned'
  )
  RETURNING * INTO ticket_row;

  INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, actor, action, detail)
  VALUES (ticket_row.tenant_id, ticket_row.id, next_actor, 'Ticket opened', next_subject);

  PERFORM platform.record_audit_event(
    ticket_row.tenant_id,
    next_actor,
    'Support ticket opened',
    ticket_row.ticket_code,
    'A support ticket was opened for this company.'
  );

  RETURN public.platform_get_support_ticket(ticket_row.ticket_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_support_ticket(ticket_key text, payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  ticket_row platform.support_tickets%ROWTYPE;
  next_status text;
  next_priority text;
  next_assignee text;
  next_note text;
  next_actor text;
  status_changed boolean := false;
BEGIN
  ticket_row := platform.find_support_ticket(ticket_key);
  IF ticket_row.id IS NULL THEN
    RAISE EXCEPTION 'ticket_not_found' USING ERRCODE = 'P0002';
  END IF;

  next_status := coalesce(nullif(btrim(payload ->> 'status'), ''), ticket_row.status);
  next_priority := coalesce(nullif(btrim(payload ->> 'priority'), ''), ticket_row.priority);
  next_assignee := coalesce(nullif(btrim(payload ->> 'assignee'), ''), ticket_row.assignee);
  next_note := btrim(coalesce(payload ->> 'note', ''));
  next_actor := btrim(coalesce(nullif(payload ->> 'actor', ''), 'Super Admin'));

  IF next_status NOT IN ('open', 'waiting', 'resolved', 'closed')
     OR next_priority NOT IN ('low', 'normal', 'high')
     OR char_length(next_assignee) < 1 OR char_length(next_assignee) > 80
     OR char_length(next_actor) < 1 OR char_length(next_actor) > 160
     OR (next_note <> '' AND (char_length(next_note) < 1 OR char_length(next_note) > 400)) THEN
    RAISE EXCEPTION 'invalid_ticket' USING ERRCODE = '22023';
  END IF;

  IF next_status IS DISTINCT FROM ticket_row.status THEN
    IF ticket_row.status = 'closed' AND next_status <> 'open' THEN
      RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
    END IF;
    IF ticket_row.status = 'resolved' AND next_status NOT IN ('open', 'closed') THEN
      RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
    END IF;
    status_changed := true;
  END IF;

  IF next_status = ticket_row.status
     AND next_priority = ticket_row.priority
     AND next_assignee = ticket_row.assignee
     AND next_note = '' THEN
    RAISE EXCEPTION 'invalid_ticket' USING ERRCODE = '22023';
  END IF;

  UPDATE platform.support_tickets
  SET status = next_status,
      priority = next_priority,
      assignee = next_assignee,
      updated_at = now(),
      closed_at = CASE
        WHEN next_status IN ('resolved', 'closed') THEN coalesce(ticket_row.closed_at, now())
        ELSE NULL
      END
  WHERE id = ticket_row.id
    AND tenant_id = ticket_row.tenant_id;

  IF status_changed THEN
    INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, actor, action, detail)
    VALUES (
      ticket_row.tenant_id,
      ticket_row.id,
      next_actor,
      'Status updated',
      'Status changed from ' || ticket_row.status || ' to ' || next_status || '.'
    );
  END IF;
  IF next_assignee IS DISTINCT FROM ticket_row.assignee THEN
    INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, actor, action, detail)
    VALUES (
      ticket_row.tenant_id,
      ticket_row.id,
      next_actor,
      'Assignee updated',
      'Assigned to ' || next_assignee || '.'
    );
  END IF;
  IF next_priority IS DISTINCT FROM ticket_row.priority THEN
    INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, actor, action, detail)
    VALUES (
      ticket_row.tenant_id,
      ticket_row.id,
      next_actor,
      'Priority updated',
      'Priority changed from ' || ticket_row.priority || ' to ' || next_priority || '.'
    );
  END IF;
  IF next_note <> '' THEN
    INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, actor, action, detail)
    VALUES (ticket_row.tenant_id, ticket_row.id, next_actor, 'Note added', next_note);
  END IF;

  PERFORM platform.record_audit_event(
    ticket_row.tenant_id,
    next_actor,
    'Support ticket updated',
    ticket_row.ticket_code,
    'The support ticket was updated.'
  );

  RETURN public.platform_get_support_ticket(ticket_row.ticket_code);
END;
$$;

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
  IF platform_list_tenant_support.tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tenant_row
  FROM platform.tenants
  WHERE id = platform_list_tenant_support.tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'tenantId', tenant_row.id,
    'name', tenant_row.name,
    'slug', tenant_row.slug,
    'tickets', coalesce(
      (
        SELECT jsonb_agg(platform.support_ticket_payload(tickets.id) ORDER BY tickets.created_at DESC)
        FROM platform.support_tickets AS tickets
        WHERE tickets.tenant_id = tenant_row.id
      ),
      '[]'::jsonb
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION platform.next_support_ticket_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.support_ticket_payload(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.find_support_ticket(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_support_tickets() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_support_ticket(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_support_ticket(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_support_ticket(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_tenant_support(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.support_ticket_events FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_support_tickets() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_support_ticket(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_support_ticket(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_support_ticket(text, jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_support(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.support_ticket_events FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_support_tickets() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_support_ticket(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_support_ticket(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_support_ticket(text, jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_tenant_support(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_support_tickets() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_support_ticket(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_support_ticket(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_support_ticket(text, jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_tenant_support(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
