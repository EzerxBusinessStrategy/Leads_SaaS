-- Lead complaints raised to a tenant company, with a public intake keyed by company slug.
-- Separate from platform.support_tickets, which stay the company-to-Super-Admin queue.
-- Scope:
--   * app.lead_complaints and app.lead_complaint_events (tenant-owned, forced RLS)
--   * public intake/status/reply RPCs that resolve the company from slug, never from a client tenant id
--   * tenant inbox RPCs for signed-in company users
--   * /complaints added to default feature paths and existing company grants
-- Rollback: drop the public functions, JSON helpers, event table, then complaint table. Complaint rows are deleted.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29 with explicit authorization.

CREATE TABLE IF NOT EXISTS app.lead_complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  complaint_number bigint NOT NULL,
  complaint_code text GENERATED ALWAYS AS ('CMP-' || lpad(complaint_number::text, 6, '0')) STORED,
  lead_id uuid NOT NULL,
  complainant_name text NOT NULL,
  complainant_email text NOT NULL,
  complainant_phone text NOT NULL DEFAULT '',
  subject text NOT NULL,
  description text NOT NULL,
  category text NOT NULL DEFAULT 'Other',
  status text NOT NULL DEFAULT 'open',
  assignee_name text NOT NULL DEFAULT 'Unassigned',
  resolution_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  CONSTRAINT lead_complaints_tenant_number_unique UNIQUE (tenant_id, complaint_number),
  CONSTRAINT lead_complaints_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT lead_complaints_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT lead_complaints_number_check CHECK (complaint_number > 0),
  CONSTRAINT lead_complaints_name_check CHECK (char_length(btrim(complainant_name)) BETWEEN 1 AND 100),
  CONSTRAINT lead_complaints_email_check CHECK (
    complainant_email = lower(complainant_email)
    AND complainant_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    AND char_length(complainant_email) <= 254
  ),
  CONSTRAINT lead_complaints_phone_check CHECK (char_length(complainant_phone) <= 40),
  CONSTRAINT lead_complaints_subject_check CHECK (char_length(btrim(subject)) BETWEEN 1 AND 160),
  CONSTRAINT lead_complaints_description_check CHECK (char_length(btrim(description)) BETWEEN 1 AND 2000),
  CONSTRAINT lead_complaints_category_check CHECK (category IN ('Service', 'Product', 'Billing', 'Delivery', 'Other')),
  CONSTRAINT lead_complaints_status_check CHECK (status IN ('open', 'in_progress', 'waiting', 'resolved', 'closed')),
  CONSTRAINT lead_complaints_assignee_check CHECK (char_length(btrim(assignee_name)) BETWEEN 1 AND 100),
  CONSTRAINT lead_complaints_resolution_check CHECK (char_length(resolution_note) <= 2000)
);

CREATE INDEX IF NOT EXISTS lead_complaints_tenant_updated_idx
  ON app.lead_complaints (tenant_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS lead_complaints_tenant_email_idx
  ON app.lead_complaints (tenant_id, complainant_email, created_at DESC);
CREATE INDEX IF NOT EXISTS lead_complaints_tenant_lead_idx
  ON app.lead_complaints (tenant_id, lead_id, created_at DESC);

CREATE TABLE IF NOT EXISTS app.lead_complaint_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  complaint_id uuid NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL,
  visibility text NOT NULL DEFAULT 'public',
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lead_complaint_events_complaint_fk FOREIGN KEY (tenant_id, complaint_id)
    REFERENCES app.lead_complaints (tenant_id, id),
  CONSTRAINT lead_complaint_events_actor_check CHECK (char_length(btrim(actor)) BETWEEN 1 AND 100),
  CONSTRAINT lead_complaint_events_action_check CHECK (char_length(btrim(action)) BETWEEN 1 AND 80),
  CONSTRAINT lead_complaint_events_detail_check CHECK (char_length(btrim(detail)) BETWEEN 1 AND 2000),
  CONSTRAINT lead_complaint_events_visibility_check CHECK (visibility IN ('public', 'internal'))
);

CREATE INDEX IF NOT EXISTS lead_complaint_events_complaint_idx
  ON app.lead_complaint_events (tenant_id, complaint_id, occurred_at);

ALTER TABLE app.lead_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.lead_complaints FORCE ROW LEVEL SECURITY;
ALTER TABLE app.lead_complaint_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.lead_complaint_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lead_complaints_tenant_isolation ON app.lead_complaints;
CREATE POLICY lead_complaints_tenant_isolation ON app.lead_complaints
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS lead_complaint_events_tenant_isolation ON app.lead_complaint_events;
CREATE POLICY lead_complaint_events_tenant_isolation ON app.lead_complaint_events
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.lead_complaints FROM PUBLIC;
REVOKE ALL ON app.lead_complaint_events FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.lead_complaint_event_json(p_event app.lead_complaint_events)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'id', p_event.id,
    'occurredAt', p_event.occurred_at,
    'actor', p_event.actor,
    'action', p_event.action,
    'detail', p_event.detail,
    'visibility', p_event.visibility
  );
$$;

CREATE OR REPLACE FUNCTION app.lead_complaint_json(p_complaint app.lead_complaints, p_include_events boolean, p_public boolean)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  lead_code text;
  lead_name text;
BEGIN
  IF p_complaint.lead_id IS NOT NULL THEN
    SELECT
      'LD-' || lpad(leads.lead_number::text, 6, '0'),
      btrim(leads.first_name || ' ' || leads.last_name)
    INTO lead_code, lead_name
    FROM app.leads AS leads
    WHERE leads.tenant_id = p_complaint.tenant_id AND leads.id = p_complaint.lead_id;
  END IF;

  RETURN jsonb_build_object(
    'id', p_complaint.complaint_code,
    'subject', p_complaint.subject,
    'description', CASE WHEN p_public THEN NULL ELSE p_complaint.description END,
    'category', p_complaint.category,
    'status', p_complaint.status,
    'complainantName', CASE WHEN p_public THEN NULL ELSE p_complaint.complainant_name END,
    'complainantEmail', CASE WHEN p_public THEN NULL ELSE p_complaint.complainant_email END,
    'complainantPhone', CASE WHEN p_public THEN NULL ELSE p_complaint.complainant_phone END,
    'leadCode', lead_code,
    'leadName', CASE WHEN p_public THEN NULL ELSE nullif(lead_name, '') END,
    'assignee', CASE WHEN p_public THEN NULL ELSE p_complaint.assignee_name END,
    'resolutionNote', CASE WHEN p_public THEN p_complaint.resolution_note ELSE p_complaint.resolution_note END,
    'createdAt', p_complaint.created_at,
    'updatedAt', p_complaint.updated_at,
    'events', CASE
      WHEN NOT p_include_events THEN '[]'::jsonb
      ELSE coalesce((
        SELECT jsonb_agg(app.lead_complaint_event_json(events) ORDER BY events.occurred_at)
        FROM app.lead_complaint_events AS events
        WHERE events.tenant_id = p_complaint.tenant_id
          AND events.complaint_id = p_complaint.id
          AND (NOT p_public OR events.visibility = 'public')
      ), '[]'::jsonb)
    END
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.find_complaint_tenant(p_slug text)
RETURNS platform.tenants
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  clean_slug text;
BEGIN
  clean_slug := lower(btrim(coalesce(p_slug, '')));
  IF clean_slug = '' OR char_length(clean_slug) > 80 OR clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN
    RETURN NULL;
  END IF;
  SELECT * INTO tenant_row
  FROM platform.tenants
  WHERE slug = clean_slug AND status <> 'suspended';
  RETURN tenant_row;
END;
$$;

CREATE OR REPLACE FUNCTION app.find_complaint_lead(p_tenant_id uuid, p_lead_code text)
RETURNS app.leads
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, pg_temp
AS $$
DECLARE
  lead_row app.leads%ROWTYPE;
  clean_code text;
  matched_number bigint;
BEGIN
  clean_code := upper(btrim(coalesce(p_lead_code, '')));
  IF p_tenant_id IS NULL OR clean_code !~ '^LD-[0-9]{1,12}$' THEN
    RETURN NULL;
  END IF;
  matched_number := substring(clean_code FROM '^LD-([0-9]{1,12})$')::bigint;
  SELECT * INTO lead_row
  FROM app.leads
  WHERE tenant_id = p_tenant_id
    AND lead_number = matched_number
    AND deleted_at IS NULL;
  RETURN lead_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_complaint_company(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
BEGIN
  tenant_row := platform.find_complaint_tenant(p_slug);
  IF tenant_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('name', tenant_row.name, 'slug', tenant_row.slug);
END;
$$;

CREATE OR REPLACE FUNCTION public.public_complaint_create(p_slug text, p_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  next_name text;
  next_email text;
  next_phone text;
  next_subject text;
  next_description text;
  next_category text;
  next_lead_code text;
  lead_row app.leads%ROWTYPE;
  next_number bigint;
  complaint_row app.lead_complaints%ROWTYPE;
  recent_count integer;
BEGIN
  tenant_row := platform.find_complaint_tenant(p_slug);
  IF tenant_row.id IS NULL OR p_input IS NULL OR jsonb_typeof(p_input) <> 'object' THEN
    RAISE EXCEPTION 'invalid_complaint' USING ERRCODE = '22023';
  END IF;
  next_name := btrim(coalesce(p_input ->> 'name', ''));
  next_email := lower(btrim(coalesce(p_input ->> 'email', '')));
  next_phone := btrim(coalesce(p_input ->> 'phone', ''));
  next_subject := btrim(coalesce(p_input ->> 'subject', ''));
  next_description := btrim(coalesce(p_input ->> 'description', ''));
  next_category := coalesce(nullif(btrim(p_input ->> 'category'), ''), 'Other');
  next_lead_code := upper(btrim(coalesce(p_input ->> 'leadCode', '')));
  IF next_lead_code = '' THEN
    RAISE EXCEPTION 'lead_id_required' USING ERRCODE = '22023';
  END IF;
  IF char_length(next_name) < 1 OR char_length(next_name) > 100
     OR next_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR char_length(next_email) > 254
     OR char_length(next_phone) > 40
     OR char_length(next_subject) < 1 OR char_length(next_subject) > 160
     OR char_length(next_description) < 1 OR char_length(next_description) > 2000
     OR next_category NOT IN ('Service', 'Product', 'Billing', 'Delivery', 'Other')
     OR next_lead_code !~ '^LD-[0-9]{1,12}$' THEN
    RAISE EXCEPTION 'invalid_complaint' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.tenant_id', tenant_row.id::text, true);
  lead_row := app.find_complaint_lead(tenant_row.id, next_lead_code);
  IF lead_row.id IS NULL THEN
    RAISE EXCEPTION 'lead_not_found' USING ERRCODE = '22023';
  END IF;
  IF btrim(lead_row.email) <> '' AND lower(btrim(lead_row.email)) <> next_email THEN
    RAISE EXCEPTION 'lead_email_mismatch' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO recent_count
  FROM app.lead_complaints
  WHERE tenant_id = tenant_row.id
    AND lead_id = lead_row.id
    AND created_at > now() - interval '24 hours';
  IF recent_count >= 8 THEN
    RAISE EXCEPTION 'complaint_rate_limited' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.lead_complaints:' || tenant_row.id::text, 0));
  SELECT coalesce(max(complaint_number), 0) + 1 INTO next_number
  FROM app.lead_complaints
  WHERE tenant_id = tenant_row.id;

  INSERT INTO app.lead_complaints (
    tenant_id, complaint_number, lead_id, complainant_name, complainant_email, complainant_phone,
    subject, description, category
  ) VALUES (
    tenant_row.id, next_number, lead_row.id, next_name, next_email, next_phone,
    next_subject, next_description, next_category
  )
  RETURNING * INTO complaint_row;

  INSERT INTO app.lead_complaint_events (tenant_id, complaint_id, actor, action, detail, visibility)
  VALUES (tenant_row.id, complaint_row.id, next_name, 'Complaint submitted', next_subject, 'public');

  RETURN jsonb_build_object(
    'id', complaint_row.complaint_code,
    'status', complaint_row.status,
    'createdAt', complaint_row.created_at
  );
END;
$$;

DROP FUNCTION IF EXISTS public.public_complaint_status(text, text, text);
CREATE OR REPLACE FUNCTION public.public_complaint_status(
  p_slug text, p_code text, p_email text, p_lead_code text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  complaint_row app.lead_complaints%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  clean_email text;
  clean_lead_code text;
BEGIN
  tenant_row := platform.find_complaint_tenant(p_slug);
  clean_email := lower(btrim(coalesce(p_email, '')));
  clean_lead_code := upper(btrim(coalesce(p_lead_code, '')));
  IF tenant_row.id IS NULL OR p_code IS NULL OR p_code !~ '^CMP-[0-9]{6}$'
     OR clean_email = '' OR clean_lead_code = '' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.tenant_id', tenant_row.id::text, true);
  lead_row := app.find_complaint_lead(tenant_row.id, clean_lead_code);
  IF lead_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT * INTO complaint_row
  FROM app.lead_complaints
  WHERE tenant_id = tenant_row.id
    AND complaint_code = p_code
    AND lead_id = lead_row.id
    AND complainant_email = clean_email;
  IF complaint_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN app.lead_complaint_json(complaint_row, true, true);
END;
$$;

DROP FUNCTION IF EXISTS public.public_complaint_reply(text, text, text, text);
CREATE OR REPLACE FUNCTION public.public_complaint_reply(
  p_slug text, p_code text, p_email text, p_lead_code text, p_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  complaint_row app.lead_complaints%ROWTYPE;
  lead_row app.leads%ROWTYPE;
  clean_email text;
  clean_lead_code text;
  next_note text;
BEGIN
  tenant_row := platform.find_complaint_tenant(p_slug);
  clean_email := lower(btrim(coalesce(p_email, '')));
  clean_lead_code := upper(btrim(coalesce(p_lead_code, '')));
  next_note := btrim(coalesce(p_note, ''));
  IF tenant_row.id IS NULL OR p_code IS NULL OR p_code !~ '^CMP-[0-9]{6}$'
     OR clean_email = '' OR clean_lead_code = ''
     OR char_length(next_note) < 1 OR char_length(next_note) > 400 THEN
    RAISE EXCEPTION 'invalid_complaint' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', tenant_row.id::text, true);
  lead_row := app.find_complaint_lead(tenant_row.id, clean_lead_code);
  IF lead_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT * INTO complaint_row
  FROM app.lead_complaints
  WHERE tenant_id = tenant_row.id
    AND complaint_code = p_code
    AND lead_id = lead_row.id
    AND complainant_email = clean_email
  FOR UPDATE;
  IF complaint_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  IF complaint_row.status = 'closed' THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;
  INSERT INTO app.lead_complaint_events (tenant_id, complaint_id, actor, action, detail, visibility)
  VALUES (tenant_row.id, complaint_row.id, complaint_row.complainant_name, 'Lead reply', next_note, 'public');
  UPDATE app.lead_complaints
  SET status = CASE WHEN complaint_row.status IN ('resolved', 'waiting') THEN 'open' ELSE complaint_row.status END,
      updated_at = now(),
      closed_at = NULL
  WHERE tenant_id = tenant_row.id AND id = complaint_row.id
  RETURNING * INTO complaint_row;
  RETURN app.lead_complaint_json(complaint_row, true, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_complaints_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023'; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  RETURN coalesce((
    SELECT jsonb_agg(app.lead_complaint_json(complaints, false, false) ORDER BY complaints.updated_at DESC)
    FROM app.lead_complaints AS complaints
    WHERE complaints.tenant_id = p_tenant_id
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_complaint_get(p_tenant_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
DECLARE
  complaint_row app.lead_complaints%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_code !~ '^CMP-[0-9]{6}$' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO complaint_row
  FROM app.lead_complaints
  WHERE tenant_id = p_tenant_id AND complaint_code = p_code;
  IF complaint_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN app.lead_complaint_json(complaint_row, true, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_complaint_reply(
  p_tenant_id uuid, p_code text, p_actor text, p_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
DECLARE
  complaint_row app.lead_complaints%ROWTYPE;
  next_note text;
BEGIN
  next_note := btrim(coalesce(p_note, ''));
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_code !~ '^CMP-[0-9]{6}$'
     OR char_length(btrim(coalesce(p_actor, ''))) < 1
     OR char_length(next_note) < 1 OR char_length(next_note) > 400 THEN
    RAISE EXCEPTION 'invalid_complaint' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO complaint_row
  FROM app.lead_complaints
  WHERE tenant_id = p_tenant_id AND complaint_code = p_code
  FOR UPDATE;
  IF complaint_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  IF complaint_row.status = 'closed' THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;
  INSERT INTO app.lead_complaint_events (tenant_id, complaint_id, actor, action, detail, visibility)
  VALUES (p_tenant_id, complaint_row.id, btrim(p_actor), 'Company reply', next_note, 'public');
  UPDATE app.lead_complaints
  SET status = CASE WHEN complaint_row.status = 'open' THEN 'in_progress' ELSE complaint_row.status END,
      assignee_name = CASE WHEN complaint_row.assignee_name = 'Unassigned' THEN btrim(p_actor) ELSE complaint_row.assignee_name END,
      updated_at = now()
  WHERE tenant_id = p_tenant_id AND id = complaint_row.id
  RETURNING * INTO complaint_row;
  RETURN app.lead_complaint_json(complaint_row, true, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_complaint_update(
  p_tenant_id uuid, p_code text, p_actor text, p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, app, pg_temp
AS $$
DECLARE
  complaint_row app.lead_complaints%ROWTYPE;
  next_status text;
  next_assignee text;
  next_resolution text;
  next_note text;
  previous_status text;
  previous_assignee text;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_code !~ '^CMP-[0-9]{6}$'
     OR char_length(btrim(coalesce(p_actor, ''))) < 1
     OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_complaint' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO complaint_row
  FROM app.lead_complaints
  WHERE tenant_id = p_tenant_id AND complaint_code = p_code
  FOR UPDATE;
  IF complaint_row.id IS NULL THEN
    RETURN NULL;
  END IF;

  previous_status := complaint_row.status;
  previous_assignee := complaint_row.assignee_name;
  next_status := coalesce(nullif(btrim(p_patch ->> 'status'), ''), complaint_row.status);
  next_assignee := coalesce(nullif(btrim(p_patch ->> 'assignee'), ''), complaint_row.assignee_name);
  next_resolution := coalesce(p_patch ->> 'resolutionNote', complaint_row.resolution_note);
  next_note := btrim(coalesce(p_patch ->> 'note', ''));
  IF next_status NOT IN ('open', 'in_progress', 'waiting', 'resolved', 'closed')
     OR char_length(next_assignee) < 1 OR char_length(next_assignee) > 100
     OR char_length(next_resolution) > 2000
     OR char_length(next_note) > 400 THEN
    RAISE EXCEPTION 'invalid_complaint' USING ERRCODE = '22023';
  END IF;

  UPDATE app.lead_complaints
  SET status = next_status,
      assignee_name = next_assignee,
      resolution_note = btrim(next_resolution),
      updated_at = now(),
      closed_at = CASE WHEN next_status = 'closed' THEN coalesce(closed_at, now()) ELSE NULL END
  WHERE tenant_id = p_tenant_id AND id = complaint_row.id
  RETURNING * INTO complaint_row;

  IF next_status <> previous_status OR next_assignee <> previous_assignee THEN
    INSERT INTO app.lead_complaint_events (tenant_id, complaint_id, actor, action, detail, visibility)
    VALUES (
      p_tenant_id,
      complaint_row.id,
      btrim(p_actor),
      'Status updated',
      next_status || ' · ' || next_assignee,
      'public'
    );
  END IF;
  IF next_note <> '' THEN
    INSERT INTO app.lead_complaint_events (tenant_id, complaint_id, actor, action, detail, visibility)
    VALUES (p_tenant_id, complaint_row.id, btrim(p_actor), 'Internal note', next_note, 'internal');
  END IF;
  RETURN app.lead_complaint_json(complaint_row, true, false);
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
    '/global-search', '/admin/users', '/admin/logs', '/admin/signatures',
    '/settings/organization', '/settings/appearance', '/settings/modules', '/settings/workflows',
    '/settings/templates', '/settings/integrations', '/settings/profile', '/support', '/complaints'
  ]::text[];
$$;

UPDATE platform.tenant_entitlements
SET feature_paths = feature_paths || ARRAY['/complaints']
WHERE NOT ('/complaints' = ANY (feature_paths));

REVOKE ALL ON FUNCTION platform.find_complaint_tenant(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.lead_complaint_event_json(app.lead_complaint_events) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.lead_complaint_json(app.lead_complaints, boolean, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.find_complaint_lead(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.public_complaint_company(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.public_complaint_create(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.public_complaint_status(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.public_complaint_reply(text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_complaints_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_complaint_get(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_complaint_reply(uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_complaint_update(uuid, text, text, jsonb) FROM PUBLIC;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.public_complaint_company(text)',
    'public.public_complaint_create(text, jsonb)',
    'public.public_complaint_status(text, text, text, text)',
    'public.public_complaint_reply(text, text, text, text, text)',
    'public.tenant_complaints_list(uuid)',
    'public.tenant_complaint_get(uuid, text)',
    'public.tenant_complaint_reply(uuid, text, text, text)',
    'public.tenant_complaint_update(uuid, text, text, jsonb)'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION app.find_complaint_lead(uuid, text) FROM anon';
    EXECUTE 'REVOKE ALL ON app.lead_complaints FROM anon';
    EXECUTE 'REVOKE ALL ON app.lead_complaint_events FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION app.find_complaint_lead(uuid, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.lead_complaints FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.lead_complaint_events FROM authenticated';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
