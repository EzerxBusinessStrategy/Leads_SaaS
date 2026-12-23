-- Super Admin platform settings directory.
-- Stores operator-visible platform configuration values separately from invoice templates.
-- Does not store secrets, tokens, or tenant business records.
-- Rollback: drop the public functions, then platform.settings and the code sequence.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa.

CREATE SEQUENCE IF NOT EXISTS platform.setting_code_seq;
REVOKE ALL ON SEQUENCE platform.setting_code_seq FROM PUBLIC;

CREATE TABLE IF NOT EXISTS platform.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_code text NOT NULL,
  name text NOT NULL,
  current_value text NOT NULL,
  availability text NOT NULL,
  state text NOT NULL DEFAULT 'not_configured',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT settings_code_key UNIQUE (setting_code),
  CONSTRAINT settings_name_key UNIQUE (name),
  CONSTRAINT settings_code_check CHECK (setting_code ~ '^SET-[0-9]{6}$'),
  CONSTRAINT settings_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  CONSTRAINT settings_value_check CHECK (char_length(btrim(current_value)) BETWEEN 1 AND 200),
  CONSTRAINT settings_availability_check CHECK (
    availability IN ('proposed', 'integration_dependent')
  ),
  CONSTRAINT settings_state_check CHECK (state IN ('not_configured', 'configured'))
);

CREATE INDEX IF NOT EXISTS settings_updated_idx
  ON platform.settings (updated_at DESC);

ALTER TABLE platform.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.settings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.settings FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.next_setting_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN 'SET-' || lpad(nextval('platform.setting_code_seq')::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION platform.setting_payload(target_setting uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  setting_row platform.settings%ROWTYPE;
BEGIN
  SELECT * INTO setting_row FROM platform.settings WHERE id = target_setting;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'id', setting_row.setting_code,
    'recordId', setting_row.id,
    'name', setting_row.name,
    'currentValue', setting_row.current_value,
    'availability', setting_row.availability,
    'state', setting_row.state,
    'createdAt', setting_row.created_at,
    'updatedAt', setting_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION platform.find_setting(setting_key text)
RETURNS platform.settings
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  setting_row platform.settings%ROWTYPE;
BEGIN
  IF setting_key IS NULL OR btrim(setting_key) = '' THEN
    RETURN NULL;
  END IF;
  SELECT * INTO setting_row
  FROM platform.settings
  WHERE setting_code = btrim(setting_key)
     OR id::text = btrim(setting_key);
  RETURN setting_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_settings()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  RETURN coalesce(
    (
      SELECT jsonb_agg(platform.setting_payload(settings.id) ORDER BY settings.name ASC)
      FROM platform.settings AS settings
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_get_setting(setting_key text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  setting_row platform.settings%ROWTYPE;
BEGIN
  setting_row := platform.find_setting(setting_key);
  IF setting_row.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN platform.setting_payload(setting_row.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_create_setting(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  setting_row platform.settings%ROWTYPE;
  next_name text;
  next_value text;
  next_availability text;
  next_state text;
BEGIN
  next_name := btrim(coalesce(payload ->> 'name', ''));
  next_value := btrim(coalesce(payload ->> 'currentValue', ''));
  next_availability := coalesce(nullif(btrim(payload ->> 'availability'), ''), 'proposed');
  next_state := coalesce(nullif(btrim(payload ->> 'state'), ''), 'configured');

  IF char_length(next_name) < 1 OR char_length(next_name) > 80
     OR char_length(next_value) < 1 OR char_length(next_value) > 200
     OR next_availability NOT IN ('proposed', 'integration_dependent')
     OR next_state NOT IN ('not_configured', 'configured') THEN
    RAISE EXCEPTION 'invalid_setting' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM platform.settings WHERE lower(name) = lower(next_name)
  ) THEN
    RAISE EXCEPTION 'setting_exists' USING ERRCODE = '23505';
  END IF;

  INSERT INTO platform.settings (
    setting_code, name, current_value, availability, state
  ) VALUES (
    platform.next_setting_code(),
    next_name,
    next_value,
    next_availability,
    next_state
  )
  RETURNING * INTO setting_row;

  RETURN public.platform_get_setting(setting_row.setting_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_update_setting(setting_key text, payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  setting_row platform.settings%ROWTYPE;
  next_name text;
  next_value text;
  next_availability text;
  next_state text;
BEGIN
  setting_row := platform.find_setting(setting_key);
  IF setting_row.id IS NULL THEN
    RAISE EXCEPTION 'setting_not_found' USING ERRCODE = 'P0002';
  END IF;

  next_name := coalesce(nullif(btrim(payload ->> 'name'), ''), setting_row.name);
  next_value := coalesce(nullif(btrim(payload ->> 'currentValue'), ''), setting_row.current_value);
  next_availability := coalesce(nullif(btrim(payload ->> 'availability'), ''), setting_row.availability);
  next_state := coalesce(nullif(btrim(payload ->> 'state'), ''), 'configured');

  IF char_length(next_name) < 1 OR char_length(next_name) > 80
     OR char_length(next_value) < 1 OR char_length(next_value) > 200
     OR next_availability NOT IN ('proposed', 'integration_dependent')
     OR next_state NOT IN ('not_configured', 'configured') THEN
    RAISE EXCEPTION 'invalid_setting' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM platform.settings
    WHERE lower(name) = lower(next_name)
      AND id <> setting_row.id
  ) THEN
    RAISE EXCEPTION 'setting_exists' USING ERRCODE = '23505';
  END IF;

  UPDATE platform.settings
  SET name = next_name,
      current_value = next_value,
      availability = next_availability,
      state = next_state,
      updated_at = now()
  WHERE id = setting_row.id;

  RETURN public.platform_get_setting(setting_row.setting_code);
END;
$$;

-- No seed rows: the directory starts empty and operators add their own settings.

REVOKE ALL ON FUNCTION platform.next_setting_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.setting_payload(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.find_setting(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_settings() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_setting(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_setting(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_update_setting(text, jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.settings FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_settings() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_setting(text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_setting(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_setting(text, jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.settings FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_settings() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_setting(text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_create_setting(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_update_setting(text, jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_settings() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_setting(text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_create_setting(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_update_setting(text, jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
