-- Super Admin platform announcements.
-- Stores draft, scheduled, published, and archived notices for companies or plans.
-- Does not send email or expose tenant business records.
-- Rollback: drop the public functions, then platform.announcements and the code sequence.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE SEQUENCE IF NOT EXISTS platform.announcement_code_seq;
REVOKE ALL ON SEQUENCE platform.announcement_code_seq FROM PUBLIC;

CREATE TABLE IF NOT EXISTS platform.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_code text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  kind text NOT NULL,
  audience text NOT NULL,
  tenant_id uuid REFERENCES platform.tenants (id),
  plan_name text REFERENCES platform.plans (name),
  status text NOT NULL DEFAULT 'draft',
  scheduled_at timestamptz,
  published_at timestamptz,
  author text NOT NULL DEFAULT 'Super Admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT announcements_code_key UNIQUE (announcement_code),
  CONSTRAINT announcements_code_check CHECK (announcement_code ~ '^ANN-[0-9]{6}$'),
  CONSTRAINT announcements_title_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  CONSTRAINT announcements_body_check CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  CONSTRAINT announcements_kind_check CHECK (
    kind IN ('Maintenance', 'Product update', 'Billing', 'Policy', 'Other')
  ),
  CONSTRAINT announcements_audience_check CHECK (audience IN ('all_companies', 'company', 'plan')),
  CONSTRAINT announcements_status_check CHECK (status IN ('draft', 'scheduled', 'published', 'archived')),
  CONSTRAINT announcements_author_check CHECK (char_length(btrim(author)) BETWEEN 1 AND 160),
  CONSTRAINT announcements_audience_target_check CHECK (
    (audience = 'all_companies' AND tenant_id IS NULL AND plan_name IS NULL)
    OR (audience = 'company' AND tenant_id IS NOT NULL AND plan_name IS NULL)
    OR (audience = 'plan' AND tenant_id IS NULL AND plan_name IS NOT NULL)
  ),
  CONSTRAINT announcements_schedule_check CHECK (
    (status = 'scheduled' AND scheduled_at IS NOT NULL)
    OR (status <> 'scheduled')
  )
);

CREATE INDEX IF NOT EXISTS announcements_status_updated_idx
  ON platform.announcements (status, updated_at DESC);

ALTER TABLE platform.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.announcements FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.announcements FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.next_announcement_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN 'ANN-' || lpad(nextval('platform.announcement_code_seq')::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION platform.announcement_payload(target_announcement uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  announcement_row platform.announcements%ROWTYPE;
  tenant_row platform.tenants%ROWTYPE;
BEGIN
  SELECT * INTO announcement_row FROM platform.announcements WHERE id = target_announcement;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF announcement_row.tenant_id IS NOT NULL THEN
    SELECT * INTO tenant_row FROM platform.tenants WHERE id = announcement_row.tenant_id;
  END IF;
  RETURN jsonb_build_object(
    'id', announcement_row.announcement_code,
    'recordId', announcement_row.id,
    'title', announcement_row.title,
    'body', announcement_row.body,
    'kind', announcement_row.kind,
    'audience', announcement_row.audience,
    'tenantId', announcement_row.tenant_id,
    'tenantCode', tenant_row.tenant_code,
    'company', tenant_row.name,
    'planName', announcement_row.plan_name,
    'status', announcement_row.status,
    'scheduledAt', announcement_row.scheduled_at,
    'publishedAt', announcement_row.published_at,
    'author', announcement_row.author,
    'createdAt', announcement_row.created_at,
    'updatedAt', announcement_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.find_announcement(announcement_key text)
RETURNS platform.announcements
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  announcement_row platform.announcements%ROWTYPE;
BEGIN
  IF announcement_key IS NULL OR btrim(announcement_key) = '' THEN
    RETURN NULL;
  END IF;
  SELECT * INTO announcement_row
  FROM platform.announcements
  WHERE announcement_code = btrim(announcement_key)
     OR id::text = btrim(announcement_key);
  RETURN announcement_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_announcements()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN coalesce(
    (
      SELECT jsonb_agg(platform.announcement_payload(announcements.id) ORDER BY announcements.updated_at DESC)
      FROM platform.announcements AS announcements
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_announcement(announcement_key text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  announcement_row platform.announcements%ROWTYPE;
BEGIN
  announcement_row := platform.find_announcement(announcement_key);
  IF announcement_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN platform.announcement_payload(announcement_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_create_announcement(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  announcement_row platform.announcements%ROWTYPE;
  next_title text;
  next_body text;
  next_kind text;
  next_audience text;
  next_tenant uuid;
  next_plan text;
  next_status text;
  next_scheduled timestamptz;
  next_author text;
BEGIN
  next_title := btrim(coalesce(payload ->> 'title', ''));
  next_body := btrim(coalesce(payload ->> 'body', ''));
  next_kind := coalesce(nullif(btrim(payload ->> 'kind'), ''), 'Other');
  next_audience := coalesce(nullif(btrim(payload ->> 'audience'), ''), 'all_companies');
  next_tenant := nullif(payload ->> 'tenantId', '')::uuid;
  next_plan := nullif(btrim(payload ->> 'planName'), '');
  next_status := coalesce(nullif(btrim(payload ->> 'status'), ''), 'draft');
  next_scheduled := nullif(payload ->> 'scheduledAt', '')::timestamptz;
  next_author := btrim(coalesce(nullif(payload ->> 'author', ''), 'Super Admin'));

  IF char_length(next_title) < 1 OR char_length(next_title) > 160
     OR char_length(next_body) < 1 OR char_length(next_body) > 4000
     OR next_kind NOT IN ('Maintenance', 'Product update', 'Billing', 'Policy', 'Other')
     OR next_audience NOT IN ('all_companies', 'company', 'plan')
     OR next_status NOT IN ('draft', 'scheduled', 'published')
     OR char_length(next_author) < 1 OR char_length(next_author) > 160 THEN
    RAISE EXCEPTION 'invalid_announcement' USING ERRCODE = '22023';
  END IF;

  IF next_audience = 'all_companies' THEN
    next_tenant := NULL;
    next_plan := NULL;
  ELSIF next_audience = 'company' THEN
    next_plan := NULL;
    IF next_tenant IS NULL OR NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = next_tenant) THEN
      RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
    END IF;
  ELSE
    next_tenant := NULL;
    IF next_plan IS NULL OR NOT EXISTS (SELECT 1 FROM platform.plans WHERE name = next_plan) THEN
      RAISE EXCEPTION 'invalid_announcement' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF next_status = 'scheduled' AND (next_scheduled IS NULL OR next_scheduled <= now()) THEN
    RAISE EXCEPTION 'invalid_announcement' USING ERRCODE = '22023';
  END IF;
  IF next_status <> 'scheduled' THEN
    next_scheduled := CASE WHEN next_status = 'published' THEN next_scheduled ELSE NULL END;
  END IF;

  INSERT INTO platform.announcements (
    announcement_code, title, body, kind, audience, tenant_id, plan_name, status,
    scheduled_at, published_at, author
  ) VALUES (
    platform.next_announcement_code(),
    next_title,
    next_body,
    next_kind,
    next_audience,
    next_tenant,
    next_plan,
    next_status,
    next_scheduled,
    CASE WHEN next_status = 'published' THEN now() ELSE NULL END,
    next_author
  )
  RETURNING * INTO announcement_row;

  IF announcement_row.tenant_id IS NOT NULL THEN
    PERFORM platform.record_audit_event(
      announcement_row.tenant_id,
      next_author,
      'Announcement saved',
      announcement_row.announcement_code,
      'A platform announcement was saved for this company.'
    );
  END IF;

  RETURN public.platform_get_announcement(announcement_row.announcement_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_announcement(announcement_key text, payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  announcement_row platform.announcements%ROWTYPE;
  next_title text;
  next_body text;
  next_kind text;
  next_audience text;
  next_tenant uuid;
  next_plan text;
  next_status text;
  next_scheduled timestamptz;
  next_author text;
BEGIN
  announcement_row := platform.find_announcement(announcement_key);
  IF announcement_row.id IS NULL THEN
    RAISE EXCEPTION 'announcement_not_found' USING ERRCODE = 'P0002';
  END IF;

  next_title := coalesce(nullif(btrim(payload ->> 'title'), ''), announcement_row.title);
  next_body := coalesce(nullif(btrim(payload ->> 'body'), ''), announcement_row.body);
  next_kind := coalesce(nullif(btrim(payload ->> 'kind'), ''), announcement_row.kind);
  next_audience := coalesce(nullif(btrim(payload ->> 'audience'), ''), announcement_row.audience);
  next_tenant := CASE
    WHEN payload ? 'tenantId' THEN nullif(payload ->> 'tenantId', '')::uuid
    ELSE announcement_row.tenant_id
  END;
  next_plan := CASE
    WHEN payload ? 'planName' THEN nullif(btrim(payload ->> 'planName'), '')
    ELSE announcement_row.plan_name
  END;
  next_status := coalesce(nullif(btrim(payload ->> 'status'), ''), announcement_row.status);
  next_scheduled := CASE
    WHEN payload ? 'scheduledAt' THEN nullif(payload ->> 'scheduledAt', '')::timestamptz
    ELSE announcement_row.scheduled_at
  END;
  next_author := btrim(coalesce(nullif(payload ->> 'author', ''), 'Super Admin'));

  IF char_length(next_title) < 1 OR char_length(next_title) > 160
     OR char_length(next_body) < 1 OR char_length(next_body) > 4000
     OR next_kind NOT IN ('Maintenance', 'Product update', 'Billing', 'Policy', 'Other')
     OR next_audience NOT IN ('all_companies', 'company', 'plan')
     OR next_status NOT IN ('draft', 'scheduled', 'published', 'archived')
     OR char_length(next_author) < 1 OR char_length(next_author) > 160 THEN
    RAISE EXCEPTION 'invalid_announcement' USING ERRCODE = '22023';
  END IF;

  IF announcement_row.status = 'archived' AND next_status <> 'draft' THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;
  IF announcement_row.status = 'published' AND next_status NOT IN ('published', 'archived') THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;

  IF next_audience = 'all_companies' THEN
    next_tenant := NULL;
    next_plan := NULL;
  ELSIF next_audience = 'company' THEN
    next_plan := NULL;
    IF next_tenant IS NULL OR NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = next_tenant) THEN
      RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
    END IF;
  ELSE
    next_tenant := NULL;
    IF next_plan IS NULL OR NOT EXISTS (SELECT 1 FROM platform.plans WHERE name = next_plan) THEN
      RAISE EXCEPTION 'invalid_announcement' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF next_status = 'scheduled' AND (next_scheduled IS NULL OR next_scheduled <= now()) THEN
    RAISE EXCEPTION 'invalid_announcement' USING ERRCODE = '22023';
  END IF;
  IF next_status = 'draft' THEN
    next_scheduled := NULL;
  END IF;

  UPDATE platform.announcements
  SET title = next_title,
      body = next_body,
      kind = next_kind,
      audience = next_audience,
      tenant_id = next_tenant,
      plan_name = next_plan,
      status = next_status,
      scheduled_at = CASE WHEN next_status IN ('scheduled', 'published') THEN next_scheduled ELSE NULL END,
      published_at = CASE
        WHEN next_status = 'published' THEN coalesce(announcement_row.published_at, now())
        WHEN next_status = 'archived' THEN announcement_row.published_at
        ELSE NULL
      END,
      updated_at = now()
  WHERE id = announcement_row.id;

  IF announcement_row.tenant_id IS NOT NULL OR next_tenant IS NOT NULL THEN
    PERFORM platform.record_audit_event(
      coalesce(next_tenant, announcement_row.tenant_id),
      next_author,
      'Announcement updated',
      announcement_row.announcement_code,
      'The platform announcement was updated.'
    );
  END IF;

  RETURN public.platform_get_announcement(announcement_row.announcement_code);
END;
$$;

REVOKE ALL ON FUNCTION platform.next_announcement_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.announcement_payload(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.find_announcement(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_announcements() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_announcement(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_announcement(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_announcement(text, jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.announcements FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_announcements() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_announcement(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_announcement(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_announcement(text, jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.announcements FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_announcements() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_announcement(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_announcement(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_announcement(text, jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_announcements() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_announcement(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_announcement(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_announcement(text, jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
