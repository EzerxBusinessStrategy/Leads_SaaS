-- Super Admin typed platform settings.
-- Replaces the empty name/value platform.settings directory from 0027 with one versioned record
-- per settings section (profile, branding, invoice rules, billing policy, usage thresholds).
-- The API validates every section before it is saved; the database enforces the allowed section
-- keys, an object-shaped value, and optimistic concurrency through a version number.
-- Stores no secrets, tokens, passwords, or tenant business records.
-- Also lets the usage worker read the storage collection interval from the usage_thresholds
-- section; the enqueue slot check uses that interval and defaults to 45 minutes.
-- Rollback: drop the public functions and platform.setting_sections, then restore
-- platform_enqueue_usage_collect from 0021. 0027 objects are not recreated.
-- Deployment: applied on hosted project dsrkpowffwtmfcwelkwa on 2026-12-21 via the Supabase MCP.

-- Retire the unused 0027 name/value settings directory (it never held production data).
DROP FUNCTION IF EXISTS public.platform_update_setting(text, jsonb);
DROP FUNCTION IF EXISTS public.platform_create_setting(jsonb);
DROP FUNCTION IF EXISTS public.platform_get_setting(text);
DROP FUNCTION IF EXISTS public.platform_list_settings();
DROP FUNCTION IF EXISTS platform.find_setting(text);
DROP FUNCTION IF EXISTS platform.setting_payload(uuid);
DROP FUNCTION IF EXISTS platform.next_setting_code();
DROP TABLE IF EXISTS platform.settings;
DROP SEQUENCE IF EXISTS platform.setting_code_seq;

CREATE TABLE IF NOT EXISTS platform.setting_sections (
  section_key text PRIMARY KEY,
  section_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  version integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT setting_sections_key_check CHECK (
    section_key IN ('profile', 'branding', 'invoice_rules', 'billing_policy', 'usage_thresholds')
  ),
  CONSTRAINT setting_sections_values_check CHECK (
    jsonb_typeof(section_values) = 'object' AND pg_column_size(section_values) <= 900000
  ),
  CONSTRAINT setting_sections_version_check CHECK (version >= 1)
);

ALTER TABLE platform.setting_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.setting_sections FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.setting_sections FROM PUBLIC;

CREATE OR REPLACE FUNCTION platform.setting_section_payload(target_key text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'key', sections.section_key,
    'values', sections.section_values,
    'version', sections.version,
    'updatedAt', sections.updated_at,
    'updatedBy', sections.updated_by
  )
  FROM platform.setting_sections AS sections
  WHERE sections.section_key = target_key;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_setting_sections()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT coalesce(
    jsonb_agg(platform.setting_section_payload(sections.section_key) ORDER BY sections.section_key),
    '[]'::jsonb
  )
  FROM platform.setting_sections AS sections;
$$;

CREATE OR REPLACE FUNCTION public.platform_save_setting_section(
  target_key text,
  new_values jsonb,
  expected_version integer,
  actor_label text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  current_row platform.setting_sections%ROWTYPE;
BEGIN
  IF target_key IS NULL
     OR target_key NOT IN ('profile', 'branding', 'invoice_rules', 'billing_policy', 'usage_thresholds')
     OR new_values IS NULL
     OR jsonb_typeof(new_values) <> 'object'
     OR expected_version IS NULL
     OR expected_version < 0 THEN
    RAISE EXCEPTION 'invalid_setting_section' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO current_row
  FROM platform.setting_sections AS sections
  WHERE sections.section_key = target_key
  FOR UPDATE;

  IF NOT FOUND THEN
    IF expected_version <> 0 THEN
      RAISE EXCEPTION 'setting_conflict' USING ERRCODE = '40001';
    END IF;
    BEGIN
      INSERT INTO platform.setting_sections (section_key, section_values, version, updated_by)
      VALUES (target_key, new_values, 1, left(coalesce(actor_label, ''), 120));
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'setting_conflict' USING ERRCODE = '40001';
    END;
  ELSE
    IF current_row.version <> expected_version THEN
      RAISE EXCEPTION 'setting_conflict' USING ERRCODE = '40001';
    END IF;
    UPDATE platform.setting_sections AS sections
    SET section_values = new_values,
        version = current_row.version + 1,
        updated_by = left(coalesce(actor_label, ''), 120),
        updated_at = now()
    WHERE sections.section_key = target_key;
  END IF;

  RETURN platform.setting_section_payload(target_key);
END;
$$;

-- Storage collection interval in minutes, read by the usage worker and the enqueue guard.
CREATE OR REPLACE FUNCTION public.platform_get_usage_interval()
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  configured integer;
BEGIN
  SELECT (sections.section_values ->> 'storageCollectionMinutes')::integer
  INTO configured
  FROM platform.setting_sections AS sections
  WHERE sections.section_key = 'usage_thresholds';
  IF configured IS NULL OR configured NOT IN (15, 30, 45, 60, 120, 360, 720, 1440) THEN
    RETURN 45;
  END IF;
  RETURN configured;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_enqueue_usage_collect(slot text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  job_id uuid;
  interval_minutes integer;
BEGIN
  interval_minutes := public.platform_get_usage_interval();
  IF slot IS NULL
     OR slot !~ '^\d{4}-\d{2}-\d{2}T([01][0-9]|2[0-3]):[0-5][0-9]:00\+05:30$'
     OR ((substr(slot, 12, 2)::integer * 60) + substr(slot, 15, 2)::integer) % interval_minutes <> 0 THEN
    RAISE EXCEPTION 'invalid_slot' USING ERRCODE = '22023';
  END IF;

  INSERT INTO platform.usage_jobs (name, slot, status, payload)
  VALUES (
    'platform.usage.collect',
    platform_enqueue_usage_collect.slot,
    'queued',
    jsonb_build_object(
      'name', 'platform.usage.collect',
      'slot', platform_enqueue_usage_collect.slot,
      'period', left(platform_enqueue_usage_collect.slot, 7)
    )
  )
  ON CONFLICT ON CONSTRAINT usage_jobs_slot_unique DO NOTHING
  RETURNING id INTO job_id;

  IF job_id IS NULL THEN
    SELECT jobs.id INTO job_id
    FROM platform.usage_jobs AS jobs
    WHERE jobs.slot = platform_enqueue_usage_collect.slot;
  END IF;

  RETURN job_id;
END;
$$;

REVOKE ALL ON FUNCTION platform.setting_section_payload(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_setting_sections() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_save_setting_section(text, jsonb, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_get_usage_interval() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.setting_sections FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_setting_sections() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_save_setting_section(text, jsonb, integer, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_usage_interval() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.setting_sections FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_setting_sections() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_save_setting_section(text, jsonb, integer, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_usage_interval() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_enqueue_usage_collect(text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_setting_sections() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_save_setting_section(text, jsonb, integer, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_usage_interval() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_enqueue_usage_collect(text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
