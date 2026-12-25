-- Tenant customer repository, workspace settings, and tenant-raised support tickets.
-- Scope:
--   * app.customer_accounts, app.customer_contacts, app.catalog_items (customers module)
--   * app.workspace_settings (organization contact, region, currency, display name)
--   * tenant ticket RPCs on the existing platform.support_tickets queue, so a company can
--     open and reply to tickets that Super Admin already manages
--   * /support added to tenant feature paths
-- Rollback: drop the new public.tenant_* functions and the four app tables. Ticket rows stay.
-- Deployment: applied to hosted project dsrkpowffwtmfcwelkwa on 2026-12-25. Contact account lookup was corrected by 0048.

CREATE TABLE IF NOT EXISTS app.customer_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  account_number bigint NOT NULL,
  account_code text GENERATED ALWAYS AS ('ACC-' || lpad(account_number::text, 6, '0')) STORED,
  name text NOT NULL,
  industry text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  country_iso text NOT NULL DEFAULT 'IN',
  status text NOT NULL DEFAULT 'Active',
  notes text NOT NULL DEFAULT '',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_accounts_tenant_number_unique UNIQUE (tenant_id, account_number),
  CONSTRAINT customer_accounts_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT customer_accounts_number_check CHECK (account_number > 0),
  CONSTRAINT customer_accounts_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  CONSTRAINT customer_accounts_industry_check CHECK (char_length(industry) <= 80),
  CONSTRAINT customer_accounts_email_check CHECK (char_length(email) <= 254),
  CONSTRAINT customer_accounts_phone_check CHECK (char_length(phone) <= 40),
  CONSTRAINT customer_accounts_address_check CHECK (char_length(address) <= 240),
  CONSTRAINT customer_accounts_country_check CHECK (country_iso ~ '^[A-Z]{2}$'),
  CONSTRAINT customer_accounts_status_check CHECK (status IN ('Active', 'Inactive')),
  CONSTRAINT customer_accounts_notes_check CHECK (char_length(notes) <= 2000),
  CONSTRAINT customer_accounts_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT customer_accounts_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE TABLE IF NOT EXISTS app.customer_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  contact_number bigint NOT NULL,
  contact_code text GENERATED ALWAYS AS ('CTC-' || lpad(contact_number::text, 6, '0')) STORED,
  account_id uuid,
  first_name text NOT NULL,
  last_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'Active',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_contacts_tenant_number_unique UNIQUE (tenant_id, contact_number),
  CONSTRAINT customer_contacts_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT customer_contacts_account_fk FOREIGN KEY (tenant_id, account_id)
    REFERENCES app.customer_accounts (tenant_id, id),
  CONSTRAINT customer_contacts_number_check CHECK (contact_number > 0),
  CONSTRAINT customer_contacts_first_name_check CHECK (char_length(btrim(first_name)) BETWEEN 1 AND 80),
  CONSTRAINT customer_contacts_last_name_check CHECK (char_length(last_name) <= 80),
  CONSTRAINT customer_contacts_email_check CHECK (char_length(email) <= 254),
  CONSTRAINT customer_contacts_phone_check CHECK (char_length(phone) <= 40),
  CONSTRAINT customer_contacts_title_check CHECK (char_length(title) <= 80),
  CONSTRAINT customer_contacts_status_check CHECK (status IN ('Active', 'Inactive')),
  CONSTRAINT customer_contacts_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT customer_contacts_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE TABLE IF NOT EXISTS app.catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  item_number bigint NOT NULL,
  item_code text GENERATED ALWAYS AS ('CAT-' || lpad(item_number::text, 6, '0')) STORED,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'Product',
  sku text NOT NULL DEFAULT '',
  unit_price numeric(14, 2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'Active',
  description text NOT NULL DEFAULT '',
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT catalog_items_tenant_number_unique UNIQUE (tenant_id, item_number),
  CONSTRAINT catalog_items_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT catalog_items_number_check CHECK (item_number > 0),
  CONSTRAINT catalog_items_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  CONSTRAINT catalog_items_kind_check CHECK (kind IN ('Product', 'Service')),
  CONSTRAINT catalog_items_sku_check CHECK (char_length(sku) <= 40),
  CONSTRAINT catalog_items_price_check CHECK (unit_price >= 0 AND unit_price < 1000000000000),
  CONSTRAINT catalog_items_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT catalog_items_status_check CHECK (status IN ('Active', 'Inactive')),
  CONSTRAINT catalog_items_description_check CHECK (char_length(description) <= 2000),
  CONSTRAINT catalog_items_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT catalog_items_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE TABLE IF NOT EXISTS app.workspace_settings (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  display_name text NOT NULL DEFAULT '',
  organization_email text NOT NULL DEFAULT '',
  organization_region text NOT NULL DEFAULT 'India',
  currency text NOT NULL DEFAULT 'INR',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_settings_display_name_check CHECK (char_length(display_name) <= 120),
  CONSTRAINT workspace_settings_email_check CHECK (char_length(organization_email) <= 254),
  CONSTRAINT workspace_settings_region_check CHECK (char_length(organization_region) BETWEEN 1 AND 80),
  CONSTRAINT workspace_settings_currency_check CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE INDEX IF NOT EXISTS customer_accounts_tenant_created_idx
  ON app.customer_accounts (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_contacts_tenant_account_idx
  ON app.customer_contacts (tenant_id, account_id);
CREATE INDEX IF NOT EXISTS catalog_items_tenant_created_idx
  ON app.catalog_items (tenant_id, created_at DESC);

ALTER TABLE app.customer_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.customer_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE app.customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.customer_contacts FORCE ROW LEVEL SECURITY;
ALTER TABLE app.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.catalog_items FORCE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.workspace_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS customer_accounts_tenant_isolation ON app.customer_accounts;
CREATE POLICY customer_accounts_tenant_isolation ON app.customer_accounts
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS customer_contacts_tenant_isolation ON app.customer_contacts;
CREATE POLICY customer_contacts_tenant_isolation ON app.customer_contacts
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS catalog_items_tenant_isolation ON app.catalog_items;
CREATE POLICY catalog_items_tenant_isolation ON app.catalog_items
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS workspace_settings_tenant_isolation ON app.workspace_settings;
CREATE POLICY workspace_settings_tenant_isolation ON app.workspace_settings
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.customer_accounts FROM PUBLIC;
REVOKE ALL ON app.customer_contacts FROM PUBLIC;
REVOKE ALL ON app.catalog_items FROM PUBLIC;
REVOKE ALL ON app.workspace_settings FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.customer_account_json(row_json jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'account_code',
    'name', row_json ->> 'name',
    'industry', row_json ->> 'industry',
    'email', row_json ->> 'email',
    'phone', row_json ->> 'phone',
    'address', row_json ->> 'address',
    'countryIso', row_json ->> 'country_iso',
    'status', row_json ->> 'status',
    'notes', row_json ->> 'notes',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

CREATE OR REPLACE FUNCTION app.customer_contact_json(row_json jsonb, account_code text, account_name text)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'contact_code',
    'accountCode', account_code,
    'accountName', account_name,
    'firstName', row_json ->> 'first_name',
    'lastName', row_json ->> 'last_name',
    'email', row_json ->> 'email',
    'phone', row_json ->> 'phone',
    'title', row_json ->> 'title',
    'status', row_json ->> 'status',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

CREATE OR REPLACE FUNCTION app.catalog_item_json(row_json jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'code', row_json ->> 'item_code',
    'name', row_json ->> 'name',
    'kind', row_json ->> 'kind',
    'sku', row_json ->> 'sku',
    'unitPrice', (row_json ->> 'unit_price'),
    'currency', row_json ->> 'currency',
    'status', row_json ->> 'status',
    'description', row_json ->> 'description',
    'ownerRef', row_json ->> 'owner_ref',
    'ownerName', row_json ->> 'owner_name',
    'createdAt', row_json ->> 'created_at',
    'updatedAt', row_json ->> 'updated_at'
  );
$$;

CREATE OR REPLACE FUNCTION public.tenant_customers_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  RETURN jsonb_build_object(
    'accounts', coalesce((
      SELECT jsonb_agg(app.customer_account_json(to_jsonb(a)) ORDER BY a.created_at DESC, a.account_number DESC)
      FROM app.customer_accounts AS a WHERE a.tenant_id = p_tenant_id
    ), '[]'::jsonb),
    'contacts', coalesce((
      SELECT jsonb_agg(
        app.customer_contact_json(to_jsonb(c), acc.account_code, acc.name)
        ORDER BY c.created_at DESC, c.contact_number DESC
      )
      FROM app.customer_contacts AS c
      LEFT JOIN app.customer_accounts AS acc
        ON acc.tenant_id = c.tenant_id AND acc.id = c.account_id
      WHERE c.tenant_id = p_tenant_id
    ), '[]'::jsonb),
    'catalog', coalesce((
      SELECT jsonb_agg(app.catalog_item_json(to_jsonb(i)) ORDER BY i.created_at DESC, i.item_number DESC)
      FROM app.catalog_items AS i WHERE i.tenant_id = p_tenant_id
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_customer_account_create(
  p_tenant_id uuid, p_owner_ref text, p_owner_name text, p_account jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_number bigint;
  created app.customer_accounts%ROWTYPE;
  next_name text;
BEGIN
  IF p_tenant_id IS NULL OR p_account IS NULL OR jsonb_typeof(p_account) <> 'object' THEN
    RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023';
  END IF;
  next_name := btrim(coalesce(p_account ->> 'name', ''));
  IF next_name = '' OR char_length(next_name) > 160 THEN
    RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023'; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  PERFORM pg_advisory_xact_lock(hashtextextended('app.customer_accounts:' || p_tenant_id::text, 0));
  SELECT coalesce(max(account_number), 0) + 1 INTO next_number
  FROM app.customer_accounts WHERE tenant_id = p_tenant_id;
  INSERT INTO app.customer_accounts (
    tenant_id, account_number, name, industry, email, phone, address, country_iso, status, notes,
    owner_ref, owner_name
  ) VALUES (
    p_tenant_id, next_number, next_name,
    left(btrim(coalesce(p_account ->> 'industry', '')), 80),
    left(btrim(coalesce(p_account ->> 'email', '')), 254),
    left(btrim(coalesce(p_account ->> 'phone', '')), 40),
    left(btrim(coalesce(p_account ->> 'address', '')), 240),
    upper(coalesce(nullif(btrim(p_account ->> 'countryIso'), ''), 'IN')),
    coalesce(nullif(btrim(p_account ->> 'status'), ''), 'Active'),
    left(btrim(coalesce(p_account ->> 'notes', '')), 2000),
    p_owner_ref, p_owner_name
  ) RETURNING * INTO created;
  RETURN app.customer_account_json(to_jsonb(created));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_customer_account_update(
  p_tenant_id uuid, p_code text, p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target_number bigint;
  updated app.customer_accounts%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^ACC-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  UPDATE app.customer_accounts AS a SET
    name = CASE WHEN p_patch ? 'name' THEN btrim(p_patch ->> 'name') ELSE a.name END,
    industry = CASE WHEN p_patch ? 'industry' THEN left(btrim(p_patch ->> 'industry'), 80) ELSE a.industry END,
    email = CASE WHEN p_patch ? 'email' THEN left(btrim(p_patch ->> 'email'), 254) ELSE a.email END,
    phone = CASE WHEN p_patch ? 'phone' THEN left(btrim(p_patch ->> 'phone'), 40) ELSE a.phone END,
    address = CASE WHEN p_patch ? 'address' THEN left(btrim(p_patch ->> 'address'), 240) ELSE a.address END,
    country_iso = CASE WHEN p_patch ? 'countryIso' THEN upper(p_patch ->> 'countryIso') ELSE a.country_iso END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE a.status END,
    notes = CASE WHEN p_patch ? 'notes' THEN left(btrim(p_patch ->> 'notes'), 2000) ELSE a.notes END,
    updated_at = now()
  WHERE a.tenant_id = p_tenant_id AND a.account_number = target_number
  RETURNING * INTO updated;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF btrim(updated.name) = '' OR updated.status NOT IN ('Active', 'Inactive') THEN
    RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023';
  END IF;
  RETURN app.customer_account_json(to_jsonb(updated));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_customer_contact_create(
  p_tenant_id uuid, p_owner_ref text, p_owner_name text, p_contact jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_number bigint;
  created app.customer_contacts%ROWTYPE;
  account_row app.customer_accounts%ROWTYPE;
  next_first text;
  requested_account_code text;
BEGIN
  IF p_tenant_id IS NULL OR p_contact IS NULL OR jsonb_typeof(p_contact) <> 'object' THEN
    RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023';
  END IF;
  next_first := btrim(coalesce(p_contact ->> 'firstName', ''));
  IF next_first = '' THEN RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023'; END IF;
  requested_account_code := nullif(btrim(coalesce(p_contact ->> 'accountCode', '')), '');
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF requested_account_code IS NOT NULL THEN
    SELECT * INTO account_row FROM app.customer_accounts AS accounts
    WHERE accounts.tenant_id = p_tenant_id AND accounts.account_code = requested_account_code;
    IF NOT FOUND THEN RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023'; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('app.customer_contacts:' || p_tenant_id::text, 0));
  SELECT coalesce(max(contact_number), 0) + 1 INTO next_number
  FROM app.customer_contacts WHERE tenant_id = p_tenant_id;
  INSERT INTO app.customer_contacts (
    tenant_id, contact_number, account_id, first_name, last_name, email, phone, title, status,
    owner_ref, owner_name
  ) VALUES (
    p_tenant_id, next_number, account_row.id, next_first,
    left(btrim(coalesce(p_contact ->> 'lastName', '')), 80),
    left(btrim(coalesce(p_contact ->> 'email', '')), 254),
    left(btrim(coalesce(p_contact ->> 'phone', '')), 40),
    left(btrim(coalesce(p_contact ->> 'title', '')), 80),
    coalesce(nullif(btrim(p_contact ->> 'status'), ''), 'Active'),
    p_owner_ref, p_owner_name
  ) RETURNING * INTO created;
  RETURN app.customer_contact_json(to_jsonb(created), account_row.account_code, account_row.name);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_customer_contact_update(
  p_tenant_id uuid, p_code text, p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target_number bigint;
  updated app.customer_contacts%ROWTYPE;
  account_row app.customer_accounts%ROWTYPE;
  requested_account_code text;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^CTC-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  IF p_patch ? 'accountCode' THEN
    requested_account_code := nullif(btrim(coalesce(p_patch ->> 'accountCode', '')), '');
    IF requested_account_code IS NOT NULL THEN
      SELECT * INTO account_row FROM app.customer_accounts AS accounts
      WHERE accounts.tenant_id = p_tenant_id AND accounts.account_code = requested_account_code;
      IF NOT FOUND THEN RAISE EXCEPTION 'invalid_account' USING ERRCODE = '22023'; END IF;
    END IF;
  END IF;
  UPDATE app.customer_contacts AS c SET
    account_id = CASE WHEN p_patch ? 'accountCode' THEN account_row.id ELSE c.account_id END,
    first_name = CASE WHEN p_patch ? 'firstName' THEN btrim(p_patch ->> 'firstName') ELSE c.first_name END,
    last_name = CASE WHEN p_patch ? 'lastName' THEN left(btrim(p_patch ->> 'lastName'), 80) ELSE c.last_name END,
    email = CASE WHEN p_patch ? 'email' THEN left(btrim(p_patch ->> 'email'), 254) ELSE c.email END,
    phone = CASE WHEN p_patch ? 'phone' THEN left(btrim(p_patch ->> 'phone'), 40) ELSE c.phone END,
    title = CASE WHEN p_patch ? 'title' THEN left(btrim(p_patch ->> 'title'), 80) ELSE c.title END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE c.status END,
    updated_at = now()
  WHERE c.tenant_id = p_tenant_id AND c.contact_number = target_number
  RETURNING * INTO updated;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF btrim(updated.first_name) = '' OR updated.status NOT IN ('Active', 'Inactive') THEN
    RAISE EXCEPTION 'invalid_contact' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO account_row FROM app.customer_accounts
  WHERE tenant_id = p_tenant_id AND id = updated.account_id;
  RETURN app.customer_contact_json(to_jsonb(updated), account_row.account_code, account_row.name);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_catalog_item_create(
  p_tenant_id uuid, p_owner_ref text, p_owner_name text, p_item jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_number bigint;
  created app.catalog_items%ROWTYPE;
  next_name text;
  next_kind text;
  next_price numeric(14, 2);
BEGIN
  IF p_tenant_id IS NULL OR p_item IS NULL OR jsonb_typeof(p_item) <> 'object' THEN
    RAISE EXCEPTION 'invalid_item' USING ERRCODE = '22023';
  END IF;
  next_name := btrim(coalesce(p_item ->> 'name', ''));
  next_kind := coalesce(nullif(btrim(p_item ->> 'kind'), ''), 'Product');
  BEGIN
    next_price := coalesce((p_item ->> 'unitPrice')::numeric, 0);
  EXCEPTION WHEN others THEN
    RAISE EXCEPTION 'invalid_item' USING ERRCODE = '22023';
  END;
  IF next_name = '' OR next_kind NOT IN ('Product', 'Service') OR next_price < 0 THEN
    RAISE EXCEPTION 'invalid_item' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  PERFORM pg_advisory_xact_lock(hashtextextended('app.catalog_items:' || p_tenant_id::text, 0));
  SELECT coalesce(max(item_number), 0) + 1 INTO next_number
  FROM app.catalog_items WHERE tenant_id = p_tenant_id;
  INSERT INTO app.catalog_items (
    tenant_id, item_number, name, kind, sku, unit_price, currency, status, description,
    owner_ref, owner_name
  ) VALUES (
    p_tenant_id, next_number, next_name, next_kind,
    left(btrim(coalesce(p_item ->> 'sku', '')), 40),
    next_price,
    upper(coalesce(nullif(btrim(p_item ->> 'currency'), ''), 'INR')),
    coalesce(nullif(btrim(p_item ->> 'status'), ''), 'Active'),
    left(btrim(coalesce(p_item ->> 'description', '')), 2000),
    p_owner_ref, p_owner_name
  ) RETURNING * INTO created;
  RETURN app.catalog_item_json(to_jsonb(created));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_catalog_item_update(
  p_tenant_id uuid, p_code text, p_patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target_number bigint;
  updated app.catalog_items%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_patch IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'invalid_item' USING ERRCODE = '22023';
  END IF;
  target_number := substring(p_code FROM '^CAT-([0-9]{1,12})$')::bigint;
  IF target_number IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  UPDATE app.catalog_items AS i SET
    name = CASE WHEN p_patch ? 'name' THEN btrim(p_patch ->> 'name') ELSE i.name END,
    kind = CASE WHEN p_patch ? 'kind' THEN p_patch ->> 'kind' ELSE i.kind END,
    sku = CASE WHEN p_patch ? 'sku' THEN left(btrim(p_patch ->> 'sku'), 40) ELSE i.sku END,
    unit_price = CASE WHEN p_patch ? 'unitPrice' THEN (p_patch ->> 'unitPrice')::numeric ELSE i.unit_price END,
    currency = CASE WHEN p_patch ? 'currency' THEN upper(p_patch ->> 'currency') ELSE i.currency END,
    status = CASE WHEN p_patch ? 'status' THEN p_patch ->> 'status' ELSE i.status END,
    description = CASE WHEN p_patch ? 'description' THEN left(btrim(p_patch ->> 'description'), 2000) ELSE i.description END,
    updated_at = now()
  WHERE i.tenant_id = p_tenant_id AND i.item_number = target_number
  RETURNING * INTO updated;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF btrim(updated.name) = '' OR updated.kind NOT IN ('Product', 'Service')
     OR updated.status NOT IN ('Active', 'Inactive') THEN
    RAISE EXCEPTION 'invalid_item' USING ERRCODE = '22023';
  END IF;
  RETURN app.catalog_item_json(to_jsonb(updated));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_settings_get(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  tenant_row platform.tenants%ROWTYPE;
  settings_row app.workspace_settings%ROWTYPE;
BEGIN
  SELECT * INTO tenant_row FROM platform.tenants WHERE id = p_tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023'; END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO settings_row FROM app.workspace_settings WHERE tenant_id = p_tenant_id;
  RETURN jsonb_build_object(
    'displayName', coalesce(nullif(settings_row.display_name, ''), tenant_row.name),
    'organizationName', tenant_row.name,
    'organizationEmail', coalesce(settings_row.organization_email, ''),
    'organizationRegion', coalesce(settings_row.organization_region, 'India'),
    'currency', coalesce(settings_row.currency, tenant_row.currency, 'INR'),
    'subdomain', tenant_row.slug,
    'updatedAt', settings_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_workspace_settings_save(p_tenant_id uuid, p_settings jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  next_name text;
  next_email text;
  next_region text;
  next_currency text;
  next_display text;
BEGIN
  IF p_tenant_id IS NULL OR p_settings IS NULL OR jsonb_typeof(p_settings) <> 'object' THEN
    RAISE EXCEPTION 'invalid_settings' USING ERRCODE = '22023';
  END IF;
  next_name := btrim(coalesce(p_settings ->> 'organizationName', ''));
  next_display := left(btrim(coalesce(p_settings ->> 'displayName', next_name)), 120);
  next_email := left(btrim(coalesce(p_settings ->> 'organizationEmail', '')), 254);
  next_region := left(btrim(coalesce(nullif(p_settings ->> 'organizationRegion', ''), 'India')), 80);
  next_currency := upper(coalesce(nullif(btrim(p_settings ->> 'currency'), ''), 'INR'));
  IF next_name = '' OR char_length(next_name) > 160 OR next_currency !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'invalid_settings' USING ERRCODE = '22023';
  END IF;
  IF next_email <> '' AND next_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'invalid_settings' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  UPDATE platform.tenants SET name = next_name, currency = next_currency WHERE id = p_tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023'; END IF;
  INSERT INTO app.workspace_settings (
    tenant_id, display_name, organization_email, organization_region, currency, updated_at
  ) VALUES (p_tenant_id, next_display, next_email, next_region, next_currency, now())
  ON CONFLICT (tenant_id) DO UPDATE SET
    display_name = excluded.display_name,
    organization_email = excluded.organization_email,
    organization_region = excluded.organization_region,
    currency = excluded.currency,
    updated_at = now();
  RETURN public.tenant_workspace_settings_get(p_tenant_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_support_list(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL THEN RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023'; END IF;
  RETURN coalesce((
    SELECT jsonb_agg(platform.support_ticket_payload(tickets.id) ORDER BY tickets.updated_at DESC)
    FROM platform.support_tickets AS tickets
    WHERE tickets.tenant_id = p_tenant_id
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_support_get(p_tenant_id uuid, p_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  ticket_row platform.support_tickets%ROWTYPE;
BEGIN
  ticket_row := platform.find_support_ticket(p_code);
  IF ticket_row.id IS NULL OR ticket_row.tenant_id <> p_tenant_id THEN
    RETURN NULL;
  END IF;
  RETURN public.platform_get_support_ticket(ticket_row.ticket_code);
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_support_create(
  p_tenant_id uuid, p_requester_name text, p_requester_email text, p_ticket jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  IF p_tenant_id IS NULL OR p_ticket IS NULL OR jsonb_typeof(p_ticket) <> 'object' THEN
    RAISE EXCEPTION 'invalid_ticket' USING ERRCODE = '22023';
  END IF;
  RETURN public.platform_create_support_ticket(jsonb_build_object(
    'tenantId', p_tenant_id,
    'subject', p_ticket ->> 'subject',
    'description', p_ticket ->> 'description',
    'category', coalesce(p_ticket ->> 'category', 'Other'),
    'priority', coalesce(p_ticket ->> 'priority', 'normal'),
    'requesterName', p_requester_name,
    'requesterEmail', p_requester_email,
    'actor', p_requester_name
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.tenant_support_reply(
  p_tenant_id uuid, p_code text, p_actor text, p_note text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  ticket_row platform.support_tickets%ROWTYPE;
  next_note text;
BEGIN
  next_note := btrim(coalesce(p_note, ''));
  IF p_tenant_id IS NULL OR char_length(next_note) < 1 OR char_length(next_note) > 400
     OR char_length(btrim(coalesce(p_actor, ''))) < 1 THEN
    RAISE EXCEPTION 'invalid_ticket' USING ERRCODE = '22023';
  END IF;
  ticket_row := platform.find_support_ticket(p_code);
  IF ticket_row.id IS NULL OR ticket_row.tenant_id <> p_tenant_id THEN
    RETURN NULL;
  END IF;
  IF ticket_row.status = 'closed' THEN
    RAISE EXCEPTION 'invalid_transition' USING ERRCODE = '22023';
  END IF;
  INSERT INTO platform.support_ticket_events (tenant_id, ticket_id, actor, action, detail)
  VALUES (ticket_row.tenant_id, ticket_row.id, btrim(p_actor), 'Company reply', next_note);
  UPDATE platform.support_tickets
  SET status = CASE WHEN ticket_row.status IN ('resolved', 'waiting') THEN 'open' ELSE ticket_row.status END,
      updated_at = now(),
      closed_at = NULL
  WHERE id = ticket_row.id AND tenant_id = ticket_row.tenant_id;
  RETURN public.platform_get_support_ticket(ticket_row.ticket_code);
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
    '/settings/templates', '/settings/integrations', '/settings/profile', '/support'
  ]::text[];
$$;

UPDATE platform.tenant_entitlements
SET feature_paths = feature_paths || ARRAY['/support']
WHERE NOT ('/support' = ANY (feature_paths));

REVOKE ALL ON FUNCTION public.tenant_customers_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_customer_account_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_customer_account_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_customer_contact_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_customer_contact_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_catalog_item_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_catalog_item_update(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_settings_get(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_workspace_settings_save(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_support_list(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_support_get(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_support_create(uuid, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_support_reply(uuid, text, text, text) FROM PUBLIC;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.tenant_customers_list(uuid)',
    'public.tenant_customer_account_create(uuid, text, text, jsonb)',
    'public.tenant_customer_account_update(uuid, text, jsonb)',
    'public.tenant_customer_contact_create(uuid, text, text, jsonb)',
    'public.tenant_customer_contact_update(uuid, text, jsonb)',
    'public.tenant_catalog_item_create(uuid, text, text, jsonb)',
    'public.tenant_catalog_item_update(uuid, text, jsonb)',
    'public.tenant_workspace_settings_get(uuid)',
    'public.tenant_workspace_settings_save(uuid, jsonb)',
    'public.tenant_support_list(uuid)',
    'public.tenant_support_get(uuid, text)',
    'public.tenant_support_create(uuid, text, text, jsonb)',
    'public.tenant_support_reply(uuid, text, text, text)'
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
    EXECUTE 'REVOKE ALL ON app.customer_accounts FROM anon';
    EXECUTE 'REVOKE ALL ON app.customer_contacts FROM anon';
    EXECUTE 'REVOKE ALL ON app.catalog_items FROM anon';
    EXECUTE 'REVOKE ALL ON app.workspace_settings FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.customer_accounts FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.customer_contacts FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.catalog_items FROM authenticated';
    EXECUTE 'REVOKE ALL ON app.workspace_settings FROM authenticated';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
