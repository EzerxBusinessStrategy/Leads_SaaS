-- Platform billing policy, usage-limit action, and profile defaults made live.
-- Reads the Super Admin settings sections (platform.setting_sections, 0028) inside the database so
-- the subscription lifecycle, workspace access, and new-company defaults follow what was saved:
--   * billing_policy: trial length at company creation, grace period after the renewal date,
--     suspension behavior (read-only or blocked), renewal reminder window, plan-change proration.
--   * usage_thresholds.limitAction: 'restrict_usage' makes a company that exceeded a plan limit
--     read-only; 'notify_only' (default) never restricts.
--   * profile: default locale, timezone and currency are stored on each new company; support
--     contact details are returned to the tenant workspace.
-- Lifecycle status is derived from stored status + renewal_at + policy at read time, so there is no
-- background job to fall behind. An operator-set stored status of 'suspended' still blocks sign-in.
-- Adds platform.subscription_changes (renewals and plan changes with the proration that was applied).
-- Rollback: restore platform_create_tenant, platform_list_tenants and tenant_admin_session_by_admin
-- from 0029/0013, drop the new public functions, platform.subscription_changes and helper
-- functions, then drop platform.tenants.locale/timezone/currency.
-- Deployment: not applied. Remote execution requires explicit authorization.

ALTER TABLE platform.tenants
  ADD COLUMN IF NOT EXISTS locale text,
  ADD COLUMN IF NOT EXISTS timezone text,
  ADD COLUMN IF NOT EXISTS currency text;

ALTER TABLE platform.tenants DROP CONSTRAINT IF EXISTS tenants_defaults_check;
ALTER TABLE platform.tenants ADD CONSTRAINT tenants_defaults_check CHECK (
  (locale IS NULL OR locale ~ '^[a-z]{2}-[A-Z]{2}$')
  AND (timezone IS NULL OR char_length(timezone) BETWEEN 1 AND 64)
  AND (currency IS NULL OR currency ~ '^[A-Z]{3}$')
);

CREATE TABLE IF NOT EXISTS platform.subscription_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  kind text NOT NULL,
  from_plan text,
  to_plan text,
  proration_mode text NOT NULL DEFAULT 'none',
  prorated boolean NOT NULL DEFAULT false,
  period_days integer,
  remaining_days integer,
  credit_minor bigint NOT NULL DEFAULT 0,
  charge_minor bigint NOT NULL DEFAULT 0,
  net_minor bigint NOT NULL DEFAULT 0,
  renewal_before timestamptz,
  renewal_after timestamptz,
  actor text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_changes_kind_check CHECK (kind IN ('renewal', 'plan_change')),
  CONSTRAINT subscription_changes_mode_check CHECK (proration_mode IN ('none', 'daily')),
  CONSTRAINT subscription_changes_amounts_check CHECK (
    credit_minor >= 0 AND charge_minor >= 0 AND net_minor = charge_minor - credit_minor
  ),
  CONSTRAINT subscription_changes_days_check CHECK (
    (period_days IS NULL OR period_days > 0)
    AND (remaining_days IS NULL OR remaining_days >= 0)
  ),
  CONSTRAINT subscription_changes_actor_check CHECK (char_length(actor) <= 120)
);

CREATE INDEX IF NOT EXISTS subscription_changes_tenant_idx
  ON platform.subscription_changes (tenant_id, created_at DESC);

ALTER TABLE platform.subscription_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_changes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON platform.subscription_changes FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------
-- Settings readers
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION platform.setting_values(target_key text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT coalesce(
    (SELECT sections.section_values FROM platform.setting_sections AS sections WHERE sections.section_key = target_key),
    '{}'::jsonb
  );
$$;

CREATE OR REPLACE FUNCTION platform.safe_int(value text, min_value integer, max_value integer, fallback integer)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  parsed integer;
BEGIN
  IF value IS NULL OR value !~ '^[0-9]{1,9}$' THEN
    RETURN fallback;
  END IF;
  parsed := value::integer;
  IF parsed < min_value OR parsed > max_value THEN
    RETURN fallback;
  END IF;
  RETURN parsed;
END;
$$;

-- The billing policy with the same defaults the Super Admin console shows for an unsaved section.
CREATE OR REPLACE FUNCTION platform.billing_policy()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  stored jsonb := platform.setting_values('billing_policy');
  reminders jsonb;
BEGIN
  IF jsonb_typeof(stored -> 'renewalReminderDays') = 'array' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(day) ORDER BY day DESC), '[]'::jsonb)
    INTO reminders
    FROM (
      SELECT DISTINCT platform.safe_int(entry, 1, 90, 0) AS day
      FROM jsonb_array_elements_text(stored -> 'renewalReminderDays') AS entry
    ) AS days
    WHERE day > 0;
  ELSE
    reminders := '[14, 7, 1]'::jsonb;
  END IF;
  RETURN jsonb_build_object(
    'trialDays', platform.safe_int(stored ->> 'trialDays', 0, 90, 14),
    'graceDays', platform.safe_int(stored ->> 'graceDays', 0, 60, 7),
    'suspensionBehavior',
      CASE WHEN stored ->> 'suspensionBehavior' IN ('read_only', 'blocked')
        THEN stored ->> 'suspensionBehavior' ELSE 'read_only' END,
    'proration',
      CASE WHEN stored ->> 'proration' IN ('none', 'daily') THEN stored ->> 'proration' ELSE 'none' END,
    'renewalReminderDays', reminders
  );
END;
$$;

-- Effective lifecycle for a stored status and renewal date under the current policy.
-- access: full | read_only | blocked. A stored 'suspended' status is an operator action and always
-- blocks; an expired renewal plus grace period follows the configured suspension behavior.
CREATE OR REPLACE FUNCTION platform.tenant_lifecycle(p_status text, p_renewal timestamptz)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  policy jsonb := platform.billing_policy();
  grace_days integer := (policy ->> 'graceDays')::integer;
  effective text := p_status;
  access text := 'full';
  grace_ends timestamptz;
  days_left integer;
  expired boolean := false;
BEGIN
  IF p_renewal IS NOT NULL THEN
    grace_ends := p_renewal + make_interval(days => grace_days);
    days_left := ceil(extract(epoch FROM (p_renewal - now())) / 86400.0)::integer;
  END IF;

  IF p_status = 'suspended' THEN
    access := 'blocked';
  ELSIF p_status IN ('trial', 'active', 'grace') AND p_renewal IS NOT NULL AND now() >= p_renewal THEN
    IF now() < grace_ends THEN
      effective := 'grace';
    ELSE
      effective := 'suspended';
      expired := true;
      access := policy ->> 'suspensionBehavior';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'status', effective,
    'access', access,
    'expired', expired,
    'graceEndsAt', grace_ends,
    'daysToRenewal', days_left
  );
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- Company directory and sign-in session read the effective status
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.platform_list_tenants()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  payload jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(item ORDER BY created_at DESC), '[]'::jsonb)
  INTO payload
  FROM (
    SELECT
      tenants.created_at,
      jsonb_strip_nulls(
        jsonb_build_object(
          'id', tenants.id,
          'tenantCode', tenants.tenant_code,
          'subscriptionCode', tenants.subscription_code,
          'name', tenants.name,
          'slug', tenants.slug,
          'status', platform.tenant_lifecycle(tenants.status, tenants.renewal_at) ->> 'status',
          'planName', tenants.plan_name,
          'billingInterval', tenants.billing_interval,
          'ownerName', tenants.owner_name,
          'ownerEmail', tenants.owner_email,
          'monthlyAmountMinor', tenants.monthly_amount_minor,
          'renewalAt', tenants.renewal_at,
          'createdAt', tenants.created_at,
          'industry', tenants.industry,
          'adminId', admins.id,
          'adminName', admins.name,
          'adminEmail', admins.email
        )
      ) AS item
    FROM platform.tenants AS tenants
    JOIN platform.tenant_admins AS admins ON admins.tenant_id = tenants.id
  ) AS listed;
  RETURN payload;
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_admin_session_by_admin(admin_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'tenantId', tenants.id,
    'tenantCode', tenants.tenant_code,
    'tenantName', tenants.name,
    'slug', tenants.slug,
    'planName', tenants.plan_name,
    'status', platform.tenant_lifecycle(tenants.status, tenants.renewal_at) ->> 'status',
    'adminId', admins.id,
    'adminName', admins.name,
    'adminEmail', admins.email,
    'mustChangePassword', admins.must_change_password
  )
  FROM platform.tenant_admins AS admins
  JOIN platform.tenants AS tenants ON tenants.id = admins.tenant_id
  WHERE admins.id = tenant_admin_session_by_admin.admin_id
    AND tenants.status <> 'suspended';
$$;

-- ---------------------------------------------------------------------------------------------
-- Company creation applies the trial length and profile defaults
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.platform_create_tenant(
  company_name text,
  workspace_slug text,
  owner_name text,
  owner_email text,
  plan_name text,
  created_by uuid,
  auth_user_id uuid,
  industry_name text DEFAULT NULL,
  password_hash text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  new_tenant uuid;
  new_admin uuid;
  new_code text;
  plan_amount integer;
  clean_company text := btrim(company_name);
  clean_slug text := btrim(workspace_slug);
  clean_owner text := btrim(owner_name);
  clean_email text := lower(btrim(owner_email));
  clean_plan text := btrim(plan_name);
  clean_industry text := nullif(btrim(coalesce(industry_name, '')), '');
  clean_hash text := nullif(btrim(coalesce(password_hash, '')), '');
  policy jsonb := platform.billing_policy();
  profile jsonb := platform.setting_values('profile');
  trial_days integer := (policy ->> 'trialDays')::integer;
  new_status text;
  new_renewal timestamptz;
BEGIN
  IF clean_company IS NULL OR char_length(clean_company) < 1 OR char_length(clean_company) > 100
    OR clean_slug IS NULL OR char_length(clean_slug) < 1 OR char_length(clean_slug) > 80
    OR clean_owner IS NULL OR char_length(clean_owner) < 1 OR char_length(clean_owner) > 100
    OR clean_plan IS NULL OR char_length(clean_plan) < 1 OR char_length(clean_plan) > 80
    OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    OR created_by IS NULL
    OR auth_user_id IS NULL
    OR (clean_industry IS NOT NULL AND char_length(clean_industry) > 80)
    OR clean_hash IS NULL
    OR clean_hash !~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'
  THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  SELECT monthly_amount_minor INTO plan_amount
  FROM platform.plans
  WHERE name = clean_plan AND active;
  IF plan_amount IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;

  IF trial_days > 0 THEN
    new_status := 'trial';
    new_renewal := now() + make_interval(days => trial_days);
  ELSE
    new_status := 'active';
    new_renewal := now() + interval '1 month';
  END IF;

  INSERT INTO platform.tenants (
    name, slug, status, plan_name, owner_name, owner_email, created_by, monthly_amount_minor, renewal_at,
    industry, locale, timezone, currency
  )
  VALUES (
    clean_company,
    clean_slug,
    new_status,
    clean_plan,
    clean_owner,
    clean_email,
    created_by,
    plan_amount,
    new_renewal,
    clean_industry,
    coalesce(nullif(profile ->> 'defaultLocale', ''), 'en-IN'),
    coalesce(nullif(profile ->> 'defaultTimezone', ''), 'Asia/Kolkata'),
    coalesce(nullif(profile ->> 'defaultCurrency', ''), 'INR')
  )
  RETURNING id, tenant_code INTO new_tenant, new_code;

  INSERT INTO platform.tenant_admins (
    tenant_id, name, email, auth_user_id, must_change_password, password_hash
  )
  VALUES (new_tenant, clean_owner, clean_email, auth_user_id, true, clean_hash)
  RETURNING id INTO new_admin;

  RETURN jsonb_build_object(
    'id', new_tenant,
    'tenantCode', new_code,
    'adminId', new_admin,
    'name', clean_company,
    'slug', clean_slug,
    'ownerName', clean_owner,
    'ownerEmail', clean_email,
    'planName', clean_plan,
    'status', new_status,
    'renewalAt', new_renewal,
    'monthlyAmountMinor', plan_amount,
    'industry', clean_industry
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'tenant_exists' USING ERRCODE = '23505';
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- Workspace gate: one call returns everything the API and workspace need to enforce policy
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.tenant_workspace_state(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  life jsonb;
  usage jsonb;
  thresholds jsonb := platform.setting_values('usage_thresholds');
  profile jsonb := platform.setting_values('profile');
  policy jsonb := platform.billing_policy();
  restricted boolean := false;
  reminder_window integer;
  days_left integer;
  effective text;
  access text;
  reminder boolean := false;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = p_tenant_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  life := platform.tenant_lifecycle(tenant_row.status, tenant_row.renewal_at);
  effective := life ->> 'status';
  access := life ->> 'access';
  days_left := (life ->> 'daysToRenewal')::integer;

  usage := platform.tenant_usage_payload(tenant_row.id);
  IF thresholds ->> 'limitAction' = 'restrict_usage' AND usage ->> 'alert' LIKE 'Exceeded%' THEN
    restricted := true;
  END IF;

  SELECT max(platform.safe_int(entry, 1, 90, 0))
  INTO reminder_window
  FROM jsonb_array_elements_text(policy -> 'renewalReminderDays') AS entry;
  IF effective IN ('trial', 'active') AND days_left IS NOT NULL AND days_left >= 0
     AND reminder_window IS NOT NULL AND days_left <= reminder_window THEN
    reminder := true;
  END IF;

  RETURN jsonb_build_object(
    'status', effective,
    'access', access,
    'expired', (life ->> 'expired')::boolean,
    'writeAllowed', access = 'full' AND NOT restricted,
    'usageRestricted', restricted,
    'usageDetail', CASE WHEN restricted THEN usage ->> 'alert' END,
    'planName', tenant_row.plan_name,
    'renewalAt', tenant_row.renewal_at,
    'graceEndsAt', life -> 'graceEndsAt',
    'daysToRenewal', days_left,
    'reminder', reminder,
    'support', jsonb_build_object(
      'productName', coalesce(nullif(profile ->> 'productName', ''), 'CRMS'),
      'email', coalesce(profile ->> 'supportEmail', ''),
      'phone', coalesce(profile ->> 'supportPhone', ''),
      'website', coalesce(profile ->> 'website', '')
    ),
    'defaults', jsonb_build_object(
      'locale', coalesce(tenant_row.locale, nullif(profile ->> 'defaultLocale', ''), 'en-IN'),
      'timezone', coalesce(tenant_row.timezone, nullif(profile ->> 'defaultTimezone', ''), 'Asia/Kolkata'),
      'currency', coalesce(tenant_row.currency, nullif(profile ->> 'defaultCurrency', ''), 'INR')
    )
  );
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- Renewal and plan change with the configured proration
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.platform_renew_tenant(p_tenant_id uuid, p_actor text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  period interval;
  period_amount bigint;
  new_renewal timestamptz;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_renewal' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF tenant_row.status = 'suspended' THEN
    RAISE EXCEPTION 'tenant_suspended' USING ERRCODE = '22023';
  END IF;

  period := CASE WHEN tenant_row.billing_interval = 'annual' THEN interval '12 months' ELSE interval '1 month' END;
  period_amount := tenant_row.monthly_amount_minor::bigint
    * CASE WHEN tenant_row.billing_interval = 'annual' THEN 12 ELSE 1 END;
  new_renewal := greatest(coalesce(tenant_row.renewal_at, now()), now()) + period;

  UPDATE platform.tenants SET status = 'active', renewal_at = new_renewal WHERE id = tenant_row.id;

  INSERT INTO platform.subscription_changes (
    tenant_id, kind, from_plan, to_plan, charge_minor, net_minor, renewal_before, renewal_after, actor
  )
  VALUES (
    tenant_row.id, 'renewal', tenant_row.plan_name, tenant_row.plan_name, period_amount, period_amount,
    tenant_row.renewal_at, new_renewal, left(coalesce(p_actor, ''), 120)
  );

  RETURN jsonb_build_object(
    'id', tenant_row.id,
    'status', 'active',
    'planName', tenant_row.plan_name,
    'renewalAt', new_renewal,
    'chargeMinor', period_amount
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_change_tenant_plan(p_tenant_id uuid, p_plan_name text, p_actor text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  new_plan platform.plans%ROWTYPE;
  clean_plan text := btrim(p_plan_name);
  policy jsonb;
  life jsonb;
  mode text;
  multiplier integer;
  period interval;
  period_start timestamptz;
  period_days integer;
  remaining_days integer;
  old_period bigint;
  new_period bigint;
  credit bigint := 0;
  charge bigint := 0;
  applied boolean := false;
BEGIN
  IF p_tenant_id IS NULL OR clean_plan IS NULL OR char_length(clean_plan) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'invalid_plan_change' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO new_plan FROM platform.plans WHERE name = clean_plan AND active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_plan_change' USING ERRCODE = '22023';
  END IF;
  IF tenant_row.plan_name = clean_plan THEN
    RAISE EXCEPTION 'plan_unchanged' USING ERRCODE = '22023';
  END IF;

  policy := platform.billing_policy();
  mode := policy ->> 'proration';
  life := platform.tenant_lifecycle(tenant_row.status, tenant_row.renewal_at);
  multiplier := CASE WHEN tenant_row.billing_interval = 'annual' THEN 12 ELSE 1 END;

  -- Only a paid, running period is prorated; a trial has nothing to credit.
  IF mode = 'daily' AND life ->> 'status' = 'active'
     AND tenant_row.renewal_at IS NOT NULL AND tenant_row.renewal_at > now() THEN
    period := CASE WHEN tenant_row.billing_interval = 'annual' THEN interval '12 months' ELSE interval '1 month' END;
    period_start := tenant_row.renewal_at - period;
    period_days := greatest(1, round(extract(epoch FROM (tenant_row.renewal_at - period_start)) / 86400.0)::integer);
    remaining_days := least(period_days, greatest(0, ceil(extract(epoch FROM (tenant_row.renewal_at - now())) / 86400.0)::integer));
    old_period := tenant_row.monthly_amount_minor::bigint * multiplier;
    new_period := new_plan.monthly_amount_minor::bigint * multiplier;
    credit := round(old_period::numeric * remaining_days / period_days)::bigint;
    charge := round(new_period::numeric * remaining_days / period_days)::bigint;
    applied := true;
  END IF;

  UPDATE platform.tenants
  SET plan_name = clean_plan, monthly_amount_minor = new_plan.monthly_amount_minor
  WHERE id = tenant_row.id;

  INSERT INTO platform.subscription_changes (
    tenant_id, kind, from_plan, to_plan, proration_mode, prorated, period_days, remaining_days,
    credit_minor, charge_minor, net_minor, renewal_before, renewal_after, actor
  )
  VALUES (
    tenant_row.id, 'plan_change', tenant_row.plan_name, clean_plan, mode, applied, period_days, remaining_days,
    credit, charge, charge - credit, tenant_row.renewal_at, tenant_row.renewal_at, left(coalesce(p_actor, ''), 120)
  );

  RETURN jsonb_build_object(
    'id', tenant_row.id,
    'planName', clean_plan,
    'monthlyAmountMinor', new_plan.monthly_amount_minor,
    'proration', jsonb_build_object(
      'mode', mode,
      'applied', applied,
      'periodDays', period_days,
      'remainingDays', remaining_days,
      'creditMinor', credit,
      'chargeMinor', charge,
      'netMinor', charge - credit
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_list_subscription_changes(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(item ORDER BY created_at DESC), '[]'::jsonb)
    FROM (
      SELECT
        changes.created_at,
        jsonb_build_object(
          'id', changes.id,
          'kind', changes.kind,
          'fromPlan', changes.from_plan,
          'toPlan', changes.to_plan,
          'prorationMode', changes.proration_mode,
          'prorated', changes.prorated,
          'periodDays', changes.period_days,
          'remainingDays', changes.remaining_days,
          'creditMinor', changes.credit_minor,
          'chargeMinor', changes.charge_minor,
          'netMinor', changes.net_minor,
          'renewalAfter', changes.renewal_after,
          'actor', changes.actor,
          'at', changes.created_at
        ) AS item
      FROM platform.subscription_changes AS changes
      WHERE changes.tenant_id = p_tenant_id
    ) AS listed
  );
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------------------------

REVOKE ALL ON FUNCTION platform.setting_values(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.safe_int(text, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.billing_policy() FROM PUBLIC;
REVOKE ALL ON FUNCTION platform.tenant_lifecycle(text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_tenants() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_admin_session_by_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_create_tenant(text, text, text, text, text, uuid, uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_state(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_renew_tenant(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_change_tenant_plan(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_list_subscription_changes(uuid) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON platform.subscription_changes FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_state(uuid) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_renew_tenant(uuid, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_change_tenant_plan(uuid, text, text) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_subscription_changes(uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON platform.subscription_changes FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.tenant_workspace_state(uuid) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_renew_tenant(uuid, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_change_tenant_plan(uuid, text, text) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_subscription_changes(uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.tenant_workspace_state(uuid) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_renew_tenant(uuid, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_change_tenant_plan(uuid, text, text) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_subscription_changes(uuid) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
