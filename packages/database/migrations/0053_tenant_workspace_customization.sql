-- Tenant workspace appearance, brand assets, lead pipeline stages, and document templates.
-- Scope:
--   * app.workspace_appearance, app.workspace_appearance_assets
--   * app.lead_pipeline_stages, app.workspace_templates
--   * service-role RPCs; tenant id comes from the verified session, never from the client
-- Rollback: drop the public functions, then the four app tables. Saved branding and templates are deleted.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-29 with explicit authorization.

CREATE TABLE IF NOT EXISTS app.workspace_appearance (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  appearance jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_appearance_object_check CHECK (jsonb_typeof(appearance) = 'object'),
  CONSTRAINT workspace_appearance_size_check CHECK (octet_length(appearance::text) <= 8192),
  CONSTRAINT workspace_appearance_version_check CHECK (version >= 1),
  CONSTRAINT workspace_appearance_updated_by_check CHECK (char_length(updated_by) <= 254)
);

CREATE TABLE IF NOT EXISTS app.workspace_appearance_assets (
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  kind text NOT NULL,
  content_type text NOT NULL,
  image_bytes bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, kind),
  CONSTRAINT workspace_appearance_assets_kind_check CHECK (kind IN ('logo', 'favicon', 'background')),
  CONSTRAINT workspace_appearance_assets_type_check CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  CONSTRAINT workspace_appearance_assets_size_check CHECK (octet_length(image_bytes) BETWEEN 12 AND 2097152)
);

CREATE TABLE IF NOT EXISTS app.lead_pipeline_stages (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  stages jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lead_pipeline_stages_array_check CHECK (jsonb_typeof(stages) = 'array'),
  CONSTRAINT lead_pipeline_stages_count_check CHECK (jsonb_array_length(stages) BETWEEN 2 AND 12),
  CONSTRAINT lead_pipeline_stages_version_check CHECK (version >= 1),
  CONSTRAINT lead_pipeline_stages_updated_by_check CHECK (char_length(updated_by) <= 254)
);

CREATE TABLE IF NOT EXISTS app.workspace_templates (
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  template_key text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, template_key),
  CONSTRAINT workspace_templates_key_check CHECK (
    template_key IN ('quotation', 'sales_outreach', 'payment_receipt', 'follow_up_email')
  ),
  CONSTRAINT workspace_templates_title_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT workspace_templates_body_check CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  CONSTRAINT workspace_templates_updated_by_check CHECK (char_length(updated_by) <= 254)
);

ALTER TABLE app.workspace_appearance ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_appearance FORCE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_appearance_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_appearance_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE app.lead_pipeline_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.lead_pipeline_stages FORCE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_templates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspace_appearance_tenant_isolation ON app.workspace_appearance;
CREATE POLICY workspace_appearance_tenant_isolation ON app.workspace_appearance
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS workspace_appearance_assets_tenant_isolation ON app.workspace_appearance_assets;
CREATE POLICY workspace_appearance_assets_tenant_isolation ON app.workspace_appearance_assets
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS lead_pipeline_stages_tenant_isolation ON app.lead_pipeline_stages;
CREATE POLICY lead_pipeline_stages_tenant_isolation ON app.lead_pipeline_stages
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS workspace_templates_tenant_isolation ON app.workspace_templates;
CREATE POLICY workspace_templates_tenant_isolation ON app.workspace_templates
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.workspace_appearance FROM PUBLIC;
REVOKE ALL ON app.workspace_appearance_assets FROM PUBLIC;
REVOKE ALL ON app.lead_pipeline_stages FROM PUBLIC;
REVOKE ALL ON app.workspace_templates FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.default_lead_pipeline_stages()
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT '["Pending","Contacted","Qualified","Demonstration","Negotiation","Quotation","Converted"]'::jsonb;
$$;

CREATE OR REPLACE FUNCTION app.default_workspace_templates()
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_array(
    jsonb_build_object(
      'key', 'quotation',
      'title', 'Quotation template',
      'body', 'Thank you for considering {{company}}. This quotation lists the agreed items, quantities, and amounts. Please review the validity date and reply to confirm.'
    ),
    jsonb_build_object(
      'key', 'sales_outreach',
      'title', 'Sales outreach',
      'body', 'Hello {{lead}}, this is {{company}}. We can help with {{purpose}}. Reply to this message if you would like a quotation or a follow-up call.'
    ),
    jsonb_build_object(
      'key', 'payment_receipt',
      'title', 'Payment receipt',
      'body', '{{company}} received {{amount}} against {{reference}}. Keep this receipt for your records. Contact {{email}} if any detail needs a correction.'
    ),
    jsonb_build_object(
      'key', 'follow_up_email',
      'title', 'Follow-up email',
      'body', 'Hello {{lead}}, following up on our last conversation. Please let {{company}} know a suitable time if you still need assistance.'
    )
  );
$$;

CREATE OR REPLACE FUNCTION app.appearance_asset_flags(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'logo', EXISTS (SELECT 1 FROM app.workspace_appearance_assets WHERE tenant_id = p_tenant_id AND kind = 'logo'),
    'favicon', EXISTS (SELECT 1 FROM app.workspace_appearance_assets WHERE tenant_id = p_tenant_id AND kind = 'favicon'),
    'background', EXISTS (SELECT 1 FROM app.workspace_appearance_assets WHERE tenant_id = p_tenant_id AND kind = 'background')
  );
$$;

CREATE OR REPLACE FUNCTION app.detect_image_content_type(p_bytes bytea)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF octet_length(p_bytes) >= 8 AND substring(p_bytes from 1 for 8) = decode('89504E470D0A1A0A', 'hex') THEN
    RETURN 'image/png';
  END IF;
  IF octet_length(p_bytes) >= 3 AND substring(p_bytes from 1 for 3) = decode('FFD8FF', 'hex') THEN
    RETURN 'image/jpeg';
  END IF;
  IF octet_length(p_bytes) >= 12
     AND substring(p_bytes from 1 for 4) = decode('52494646', 'hex')
     AND substring(p_bytes from 9 for 4) = decode('57454250', 'hex') THEN
    RETURN 'image/webp';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_appearance_get(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  appearance_row app.workspace_appearance%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO appearance_row FROM app.workspace_appearance WHERE tenant_id = p_tenant_id;
  RETURN jsonb_build_object(
    'appearance', appearance_row.appearance,
    'assets', app.appearance_asset_flags(p_tenant_id),
    'version', coalesce(appearance_row.version, 0),
    'updatedAt', appearance_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_appearance_save(
  p_tenant_id uuid,
  p_appearance jsonb,
  p_updated_by text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL OR p_appearance IS NULL OR jsonb_typeof(p_appearance) <> 'object'
     OR octet_length(p_appearance::text) > 8192 THEN
    RAISE EXCEPTION 'invalid_appearance' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  INSERT INTO app.workspace_appearance (tenant_id, appearance, version, updated_by, updated_at)
  VALUES (p_tenant_id, p_appearance, 1, left(btrim(coalesce(p_updated_by, '')), 254), now())
  ON CONFLICT (tenant_id) DO UPDATE SET
    appearance = excluded.appearance,
    version = app.workspace_appearance.version + 1,
    updated_by = excluded.updated_by,
    updated_at = now();
  RETURN public.tenant_workspace_appearance_get(p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_appearance_asset_get(p_tenant_id uuid, p_kind text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  asset_row app.workspace_appearance_assets%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('logo', 'favicon', 'background') THEN
    RAISE EXCEPTION 'invalid_appearance_asset' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO asset_row
  FROM app.workspace_appearance_assets
  WHERE tenant_id = p_tenant_id AND kind = p_kind;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'kind', asset_row.kind,
    'contentType', asset_row.content_type,
    'dataBase64', encode(asset_row.image_bytes, 'base64')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_appearance_asset_save(
  p_tenant_id uuid,
  p_kind text,
  p_data_base64 text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  image bytea;
  detected text;
BEGIN
  IF p_tenant_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('logo', 'favicon', 'background') THEN
    RAISE EXCEPTION 'invalid_appearance_asset' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF p_data_base64 IS NULL OR btrim(p_data_base64) = '' THEN
    DELETE FROM app.workspace_appearance_assets WHERE tenant_id = p_tenant_id AND kind = p_kind;
    RETURN public.tenant_workspace_appearance_get(p_tenant_id);
  END IF;
  image := decode(p_data_base64, 'base64');
  detected := app.detect_image_content_type(image);
  IF detected IS NULL OR octet_length(image) < 12 OR octet_length(image) > 2097152 THEN
    RAISE EXCEPTION 'invalid_appearance_asset' USING ERRCODE = '22023';
  END IF;
  INSERT INTO app.workspace_appearance_assets (tenant_id, kind, content_type, image_bytes, updated_at)
  VALUES (p_tenant_id, p_kind, detected, image, now())
  ON CONFLICT (tenant_id, kind) DO UPDATE SET
    content_type = excluded.content_type,
    image_bytes = excluded.image_bytes,
    updated_at = now();
  RETURN public.tenant_workspace_appearance_get(p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_lead_pipeline_get(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  pipeline_row app.lead_pipeline_stages%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO pipeline_row FROM app.lead_pipeline_stages WHERE tenant_id = p_tenant_id;
  RETURN jsonb_build_object(
    'stages', coalesce(pipeline_row.stages, app.default_lead_pipeline_stages()),
    'version', coalesce(pipeline_row.version, 0),
    'updatedAt', pipeline_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_lead_pipeline_save(
  p_tenant_id uuid,
  p_stages jsonb,
  p_updated_by text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  stage text;
  seen text[] := ARRAY[]::text[];
  used text;
BEGIN
  IF p_tenant_id IS NULL OR p_stages IS NULL OR jsonb_typeof(p_stages) <> 'array'
     OR jsonb_array_length(p_stages) < 2 OR jsonb_array_length(p_stages) > 12 THEN
    RAISE EXCEPTION 'invalid_pipeline' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  FOR stage IN SELECT btrim(value) FROM jsonb_array_elements_text(p_stages) LOOP
    IF stage = '' OR char_length(stage) > 60 THEN
      RAISE EXCEPTION 'invalid_pipeline' USING ERRCODE = '22023';
    END IF;
    IF lower(stage) = ANY (SELECT lower(item) FROM unnest(seen) AS item) THEN
      RAISE EXCEPTION 'invalid_pipeline' USING ERRCODE = '22023';
    END IF;
    seen := seen || stage;
  END LOOP;
  SELECT leads.status INTO used
  FROM app.leads AS leads
  WHERE leads.tenant_id = p_tenant_id
    AND leads.deleted_at IS NULL
    AND NOT (leads.status = ANY (seen))
  LIMIT 1;
  IF used IS NOT NULL THEN
    RAISE EXCEPTION 'pipeline_stage_in_use' USING ERRCODE = '22023';
  END IF;
  INSERT INTO app.lead_pipeline_stages (tenant_id, stages, version, updated_by, updated_at)
  VALUES (
    p_tenant_id,
    (SELECT jsonb_agg(to_jsonb(item) ORDER BY ordinality) FROM unnest(seen) WITH ORDINALITY AS t(item, ordinality)),
    1,
    left(btrim(coalesce(p_updated_by, '')), 254),
    now()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    stages = excluded.stages,
    version = app.lead_pipeline_stages.version + 1,
    updated_by = excluded.updated_by,
    updated_at = now();
  RETURN public.tenant_lead_pipeline_get(p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_templates_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  defaults jsonb;
  saved jsonb;
BEGIN
  IF p_tenant_id IS NULL OR NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  defaults := app.default_workspace_templates();
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'key', templates.template_key,
    'title', templates.title,
    'body', templates.body,
    'updatedAt', templates.updated_at
  ) ORDER BY templates.template_key), '[]'::jsonb)
  INTO saved
  FROM app.workspace_templates AS templates
  WHERE templates.tenant_id = p_tenant_id;
  RETURN jsonb_build_object(
    'templates', (
      SELECT jsonb_agg(
        coalesce(
          (
            SELECT item
            FROM jsonb_array_elements(saved) AS item
            WHERE item ->> 'key' = def ->> 'key'
          ),
          def
        )
        ORDER BY def ->> 'key'
      )
      FROM jsonb_array_elements(defaults) AS def
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_template_save(
  p_tenant_id uuid,
  p_key text,
  p_template jsonb,
  p_updated_by text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_title text;
  next_body text;
BEGIN
  IF p_tenant_id IS NULL OR p_key IS NULL
     OR p_key NOT IN ('quotation', 'sales_outreach', 'payment_receipt', 'follow_up_email')
     OR p_template IS NULL OR jsonb_typeof(p_template) <> 'object' THEN
    RAISE EXCEPTION 'invalid_template' USING ERRCODE = '22023';
  END IF;
  next_title := btrim(coalesce(p_template ->> 'title', ''));
  next_body := btrim(coalesce(p_template ->> 'body', ''));
  IF next_title = '' OR char_length(next_title) > 120 OR next_body = '' OR char_length(next_body) > 4000 THEN
    RAISE EXCEPTION 'invalid_template' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM platform.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  INSERT INTO app.workspace_templates (tenant_id, template_key, title, body, updated_by, updated_at)
  VALUES (p_tenant_id, p_key, next_title, next_body, left(btrim(coalesce(p_updated_by, '')), 254), now())
  ON CONFLICT (tenant_id, template_key) DO UPDATE SET
    title = excluded.title,
    body = excluded.body,
    updated_by = excluded.updated_by,
    updated_at = now();
  RETURN public.tenant_workspace_templates_list(p_tenant_id);
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_workspace_appearance_get(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_appearance_save(uuid, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_appearance_asset_get(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_appearance_asset_save(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_lead_pipeline_get(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_lead_pipeline_save(uuid, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_templates_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_template_save(uuid, text, jsonb, text) FROM PUBLIC;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.tenant_workspace_appearance_get(uuid)',
    'public.tenant_workspace_appearance_save(uuid, jsonb, text)',
    'public.tenant_workspace_appearance_asset_get(uuid, text)',
    'public.tenant_workspace_appearance_asset_save(uuid, text, text)',
    'public.tenant_lead_pipeline_get(uuid)',
    'public.tenant_lead_pipeline_save(uuid, jsonb, text)',
    'public.tenant_workspace_templates_list(uuid)',
    'public.tenant_workspace_template_save(uuid, text, jsonb, text)'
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
    EXECUTE 'REVOKE ALL ON app.workspace_appearance FROM anon';
    EXECUTE 'REVOKE ALL ON app.workspace_appearance_assets FROM anon';
    EXECUTE 'REVOKE ALL ON app.lead_pipeline_stages FROM anon';
    EXECUTE 'REVOKE ALL ON app.workspace_templates FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.workspace_appearance FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.workspace_appearance_assets FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.lead_pipeline_stages FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.workspace_templates FROM authenticated';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
