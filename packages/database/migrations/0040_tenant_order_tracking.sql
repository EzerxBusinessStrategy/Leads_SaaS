-- Tenant order tracking: workflow, orders created from issued tax invoices, per-order stages and history.
-- Scope: app.order_tracking_workflows, app.order_trackings, app.order_tracking_stages,
-- app.order_tracking_activities, guard triggers, helper functions, service-role-only public.tenant_order_tracking*
-- RPCs used by the NestJS API after it resolves the tenant from a verified administrator session, and a
-- replacement public.tenant_lead_journey that also returns orders.
-- Design notes:
--   * An order tracks the fulfilment of one Issued tax invoice (one order per invoice). Clients name only the
--     invoice; the lead, customer, value, currency, goods summary and addresses are resolved and snapshotted here
--     from the database. Delivery provider and tracking reference are pre-filled from the invoice, then the newest
--     active challan, then the newest active e-way bill's transporter.
--   * Each order receives a per-tenant number (OT-000001) under an advisory lock.
--   * The workflow is configured per tenant (app.order_tracking_workflows). Until an administrator saves one, a
--     six-stage default (version 1) applies. When an order is created its enabled stages are copied onto it; later
--     workflow edits never change existing orders. The stored version only advances when the workflow changes.
--   * Stage rules are enforced in the database: statuses Pending / In Progress / Completed / Skipped; only
--     optional stages can be skipped; a stage can start or complete only after every earlier stage is Completed or
--     Skipped; start and completion times are required for the matching status, cannot be in the future and
--     completion cannot precede the start; moving a stage back while later stages progressed needs confirmation.
--     No status implies shipment or delivery without the times and details a person recorded.
--   * Order status, progress, current stage and SLA delay are derived from the stages, never typed by a client.
--     An order is delayed when an In Progress stage has passed its expected hours.
--   * Orders, stages and history are never deleted. History is append-only. Orders keep their invoice link and
--     snapshot; only assignment, delivery provider, tracking reference, remarks and derived status change.
--   * Linked challans, e-way bills, e-invoices, payment status and dispatched quantities are read live from their
--     own tables for the order's invoice.
--   * The lead journey returns orders as 'order' events (operations module) with an 'orders' count; orders carry
--     no amount in the journey so values are not counted twice.
-- Rollback: restore public.tenant_lead_journey from 0039, drop the public.tenant_order_tracking* functions and the
--   app.order_* helpers, then drop app.order_tracking_activities, app.order_tracking_stages, app.order_trackings
--   and app.order_tracking_workflows (in that order). Rolling back deletes order tracking rows.
-- Deployment: applied to Supabase project dsrkpowffwtmfcwelkwa on 2026-12-23 with explicit authorization, after a
--   rolled-back dry run. The dry run found that the order guard compared the generated order_code, which a BEFORE
--   trigger sees unset; order_code is now excluded from that comparison. Verified after apply: 4 tables with forced
--   RLS, 9 service-role-only RPCs, journey returns orders, tables hold no rows. Ledger: 0040_tenant_order_tracking.sql.

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------------------------------------
-- Workflow definition helpers
-- ---------------------------------------------------------------------------------------------------------

-- A workflow is an array of 1..20 stages [{id, name, sequence, defaultExpectedHours, enabled, required}] with
-- unique ids and names, at least one enabled required stage, and expected hours null or in (0, 8760].
CREATE OR REPLACE FUNCTION app.valid_order_workflow(stages jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF jsonb_typeof(stages) IS DISTINCT FROM 'array' OR jsonb_array_length(stages) NOT BETWEEN 1 AND 20 THEN
    RETURN false;
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(stages) AS s WHERE jsonb_typeof(s) <> 'object') THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(stages) AS s
    WHERE coalesce(s ->> 'id', '') !~ '^[a-z0-9][a-z0-9-]{0,63}$'
      OR char_length(btrim(coalesce(s ->> 'name', ''))) NOT BETWEEN 1 AND 80
      OR jsonb_typeof(s -> 'enabled') IS DISTINCT FROM 'boolean'
      OR jsonb_typeof(s -> 'required') IS DISTINCT FROM 'boolean'
      OR CASE jsonb_typeof(s -> 'defaultExpectedHours')
        WHEN 'null' THEN false
        WHEN 'number' THEN NOT ((s ->> 'defaultExpectedHours')::numeric > 0 AND (s ->> 'defaultExpectedHours')::numeric <= 8760)
        ELSE true
      END
  ) THEN
    RETURN false;
  END IF;
  IF (SELECT count(DISTINCT s ->> 'id') FROM jsonb_array_elements(stages) AS s) <> jsonb_array_length(stages)
     OR (SELECT count(DISTINCT lower(btrim(s ->> 'name'))) FROM jsonb_array_elements(stages) AS s) <> jsonb_array_length(stages) THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM jsonb_array_elements(stages) AS s
    WHERE (s ->> 'enabled')::boolean AND (s ->> 'required')::boolean
  );
END;
$$;

-- Stage details are a flat object of short text values (delivery provider, received by, and similar).
CREATE OR REPLACE FUNCTION app.valid_order_stage_details(details jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_typeof(details) = 'object'
    AND (SELECT count(*) FROM jsonb_object_keys(details)) <= 30
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_each(details) AS e
      WHERE e.key !~ '^[A-Za-z][A-Za-z0-9_]{0,39}$'
        OR jsonb_typeof(e.value) <> 'string'
        OR char_length(e.value #>> '{}') > 500
    );
$$;

-- The workflow a company starts with until an administrator saves its own.
CREATE OR REPLACE FUNCTION app.default_order_workflow()
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', 'general-business-' || t.n,
      'name', t.name,
      'sequence', t.n,
      'defaultExpectedHours', NULL::numeric,
      'enabled', true,
      'required', true
    )
    ORDER BY t.n
  )
  FROM unnest(ARRAY['Order Confirmation', 'Processing', 'Fulfillment', 'Delivery / Handover', 'Customer Acceptance', 'Closure'])
    WITH ORDINALITY AS t (name, n);
$$;

REVOKE ALL ON FUNCTION app.valid_order_workflow(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.valid_order_stage_details(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION app.default_order_workflow() FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS app.order_tracking_workflows (
  tenant_id uuid PRIMARY KEY REFERENCES platform.tenants (id),
  template text NOT NULL DEFAULT 'general-business',
  version integer NOT NULL DEFAULT 2,
  stages jsonb NOT NULL,
  updated_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_tracking_workflows_template_check CHECK (
    template IN (
      'general-business', 'medical-devices', 'manufacturing', 'wholesale-distribution',
      'professional-services', 'software-it', 'retail-ecommerce', 'custom'
    )
  ),
  CONSTRAINT order_tracking_workflows_version_check CHECK (version >= 1),
  CONSTRAINT order_tracking_workflows_stages_check CHECK (app.valid_order_workflow(stages)),
  CONSTRAINT order_tracking_workflows_actor_check CHECK (char_length(updated_by) <= 254)
);

CREATE TABLE IF NOT EXISTS app.order_trackings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  order_number bigint NOT NULL,
  order_code text GENERATED ALWAYS AS ('OT-' || lpad(order_number::text, 6, '0')) STORED,
  tax_invoice_id uuid NOT NULL,
  lead_id uuid NOT NULL,
  invoice_code text NOT NULL,
  customer_name text NOT NULL,
  invoice_date date NOT NULL,
  order_date date NOT NULL,
  assigned_to text NOT NULL DEFAULT '',
  contact_person text NOT NULL DEFAULT '',
  contact_mobile text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  billing_address text NOT NULL DEFAULT '',
  shipping_address text NOT NULL DEFAULT '',
  product_details text NOT NULL DEFAULT '',
  quantity_text text NOT NULL DEFAULT '',
  invoice_value numeric(18, 2) NOT NULL,
  currency text NOT NULL,
  courier_name text NOT NULL DEFAULT '',
  tracking_number text NOT NULL DEFAULT '',
  remarks text NOT NULL DEFAULT '',
  workflow_template text NOT NULL,
  workflow_version integer NOT NULL,
  status text NOT NULL DEFAULT 'Pending',
  started_at timestamptz,
  completed_at timestamptz,
  owner_ref text NOT NULL,
  owner_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_trackings_tenant_number_unique UNIQUE (tenant_id, order_number),
  CONSTRAINT order_trackings_tenant_id_unique UNIQUE (tenant_id, id),
  CONSTRAINT order_trackings_tenant_invoice_unique UNIQUE (tenant_id, tax_invoice_id),
  CONSTRAINT order_trackings_tax_invoice_fk FOREIGN KEY (tenant_id, tax_invoice_id)
    REFERENCES app.tax_invoices (tenant_id, id),
  CONSTRAINT order_trackings_lead_fk FOREIGN KEY (tenant_id, lead_id)
    REFERENCES app.leads (tenant_id, id),
  CONSTRAINT order_trackings_number_check CHECK (order_number > 0),
  CONSTRAINT order_trackings_status_check CHECK (status IN ('Pending', 'In Progress', 'Completed')),
  CONSTRAINT order_trackings_completed_check CHECK ((status = 'Completed') = (completed_at IS NOT NULL)),
  CONSTRAINT order_trackings_value_check CHECK (invoice_value >= 0),
  CONSTRAINT order_trackings_text_check CHECK (
    char_length(assigned_to) <= 120 AND char_length(contact_person) <= 160 AND char_length(contact_mobile) <= 40
    AND char_length(email) <= 254 AND char_length(billing_address) <= 500 AND char_length(shipping_address) <= 500
    AND char_length(product_details) <= 1000 AND char_length(quantity_text) <= 200
    AND char_length(courier_name) <= 160 AND char_length(tracking_number) <= 120 AND char_length(remarks) <= 2000
    AND char_length(currency) BETWEEN 1 AND 8
  ),
  CONSTRAINT order_trackings_workflow_version_check CHECK (workflow_version >= 1),
  CONSTRAINT order_trackings_owner_ref_check CHECK (char_length(owner_ref) BETWEEN 1 AND 254),
  CONSTRAINT order_trackings_owner_name_check CHECK (char_length(owner_name) BETWEEN 1 AND 100)
);

CREATE INDEX IF NOT EXISTS order_trackings_tenant_created_idx ON app.order_trackings (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_trackings_tenant_status_idx ON app.order_trackings (tenant_id, status);
CREATE INDEX IF NOT EXISTS order_trackings_tenant_lead_idx ON app.order_trackings (tenant_id, lead_id);
CREATE INDEX IF NOT EXISTS order_trackings_code_trgm_idx ON app.order_trackings USING gin (order_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS order_trackings_invoice_code_trgm_idx
  ON app.order_trackings USING gin (invoice_code extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS order_trackings_customer_trgm_idx
  ON app.order_trackings USING gin (customer_name extensions.gin_trgm_ops);

CREATE TABLE IF NOT EXISTS app.order_tracking_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  order_id uuid NOT NULL,
  stage_key text NOT NULL,
  name text NOT NULL,
  sequence integer NOT NULL,
  required boolean NOT NULL,
  expected_hours numeric(8, 2),
  status text NOT NULL DEFAULT 'Pending',
  started_at timestamptz,
  due_at timestamptz,
  completed_at timestamptz,
  assigned_to text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_tracking_stages_order_fk FOREIGN KEY (tenant_id, order_id)
    REFERENCES app.order_trackings (tenant_id, id),
  CONSTRAINT order_tracking_stages_key_unique UNIQUE (tenant_id, order_id, stage_key),
  CONSTRAINT order_tracking_stages_sequence_unique UNIQUE (tenant_id, order_id, sequence),
  CONSTRAINT order_tracking_stages_key_check CHECK (stage_key ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  CONSTRAINT order_tracking_stages_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  CONSTRAINT order_tracking_stages_sequence_check CHECK (sequence BETWEEN 1 AND 20),
  CONSTRAINT order_tracking_stages_hours_check CHECK (expected_hours IS NULL OR (expected_hours > 0 AND expected_hours <= 8760)),
  CONSTRAINT order_tracking_stages_status_check CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Skipped')),
  CONSTRAINT order_tracking_stages_times_check CHECK (
    (status = 'Pending' AND started_at IS NULL AND completed_at IS NULL)
    OR (status = 'In Progress' AND started_at IS NOT NULL AND completed_at IS NULL)
    OR (status = 'Completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL AND completed_at >= started_at)
    OR (status = 'Skipped' AND NOT required AND started_at IS NULL AND completed_at IS NULL)
  ),
  CONSTRAINT order_tracking_stages_text_check CHECK (
    char_length(assigned_to) <= 120 AND char_length(notes) <= 1200 AND app.valid_order_stage_details(details)
  )
);

CREATE INDEX IF NOT EXISTS order_tracking_stages_order_idx ON app.order_tracking_stages (tenant_id, order_id, sequence);
CREATE INDEX IF NOT EXISTS order_tracking_stages_status_idx ON app.order_tracking_stages (tenant_id, stage_key, status);

CREATE TABLE IF NOT EXISTS app.order_tracking_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  order_id uuid NOT NULL,
  stage_key text,
  action text NOT NULL,
  previous_value text NOT NULL DEFAULT '',
  new_value text NOT NULL DEFAULT '',
  actor_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_tracking_activities_order_fk FOREIGN KEY (tenant_id, order_id)
    REFERENCES app.order_trackings (tenant_id, id),
  CONSTRAINT order_tracking_activities_text_check CHECK (
    char_length(btrim(action)) BETWEEN 1 AND 160 AND char_length(previous_value) <= 2000
    AND char_length(new_value) <= 2000 AND char_length(actor_name) BETWEEN 1 AND 100
  )
);

CREATE INDEX IF NOT EXISTS order_tracking_activities_order_idx ON app.order_tracking_activities (tenant_id, order_id, seq DESC);

ALTER TABLE app.order_tracking_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_tracking_workflows FORCE ROW LEVEL SECURITY;
ALTER TABLE app.order_trackings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_trackings FORCE ROW LEVEL SECURITY;
ALTER TABLE app.order_tracking_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_tracking_stages FORCE ROW LEVEL SECURITY;
ALTER TABLE app.order_tracking_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.order_tracking_activities FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_tracking_workflows_tenant_isolation ON app.order_tracking_workflows;
CREATE POLICY order_tracking_workflows_tenant_isolation ON app.order_tracking_workflows
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS order_trackings_tenant_isolation ON app.order_trackings;
CREATE POLICY order_trackings_tenant_isolation ON app.order_trackings
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS order_tracking_stages_tenant_isolation ON app.order_tracking_stages;
CREATE POLICY order_tracking_stages_tenant_isolation ON app.order_tracking_stages
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
DROP POLICY IF EXISTS order_tracking_activities_tenant_isolation ON app.order_tracking_activities;
CREATE POLICY order_tracking_activities_tenant_isolation ON app.order_tracking_activities
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

REVOKE ALL ON app.order_tracking_workflows FROM PUBLIC;
REVOKE ALL ON app.order_trackings FROM PUBLIC;
REVOKE ALL ON app.order_tracking_stages FROM PUBLIC;
REVOKE ALL ON app.order_tracking_activities FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------
-- Guard triggers: rows are never deleted; the invoice link and snapshots never change; history is append-only.
-- ---------------------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION app.guard_order_trackings()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  changeable text[] := ARRAY[
    'assigned_to', 'courier_name', 'tracking_number', 'remarks', 'status', 'started_at', 'completed_at', 'updated_at',
    -- Generated from order_number; a BEFORE trigger sees it unset on NEW, so it is not compared.
    'order_code'
  ];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'order tracking records cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - changeable) IS DISTINCT FROM (to_jsonb(OLD) - changeable) THEN
    RAISE EXCEPTION 'the invoice link and snapshot of an order tracking record cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.guard_order_tracking_stages()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  changeable text[] := ARRAY[
    'expected_hours', 'status', 'started_at', 'due_at', 'completed_at', 'assigned_to', 'notes', 'details', 'updated_at'
  ];
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'order tracking stages cannot be deleted' USING ERRCODE = '23514';
  END IF;
  IF (to_jsonb(NEW) - changeable) IS DISTINCT FROM (to_jsonb(OLD) - changeable) THEN
    RAISE EXCEPTION 'the name, order and required flag of a stage cannot be changed' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.guard_order_tracking_activities()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'order tracking history is append-only' USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS order_trackings_guard ON app.order_trackings;
CREATE TRIGGER order_trackings_guard
  BEFORE UPDATE OR DELETE ON app.order_trackings
  FOR EACH ROW EXECUTE FUNCTION app.guard_order_trackings();
DROP TRIGGER IF EXISTS order_tracking_stages_guard ON app.order_tracking_stages;
CREATE TRIGGER order_tracking_stages_guard
  BEFORE UPDATE OR DELETE ON app.order_tracking_stages
  FOR EACH ROW EXECUTE FUNCTION app.guard_order_tracking_stages();
DROP TRIGGER IF EXISTS order_tracking_activities_guard ON app.order_tracking_activities;
CREATE TRIGGER order_tracking_activities_guard
  BEFORE UPDATE OR DELETE ON app.order_tracking_activities
  FOR EACH ROW EXECUTE FUNCTION app.guard_order_tracking_activities();

REVOKE ALL ON FUNCTION app.guard_order_trackings() FROM PUBLIC;
REVOKE ALL ON FUNCTION app.guard_order_tracking_stages() FROM PUBLIC;
REVOKE ALL ON FUNCTION app.guard_order_tracking_activities() FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------
-- Derived values
-- ---------------------------------------------------------------------------------------------------------

-- Progress, current stage and SLA delay of one order, read from its stages.
--   counted: stages that apply (not Skipped); done: Completed stages; progress: done / counted in percent.
--   delayed: an In Progress stage whose expected hours have passed since it started.
CREATE OR REPLACE FUNCTION app.order_tracking_metrics(p_tenant_id uuid, p_order_id uuid)
RETURNS TABLE (
  counted integer,
  done integer,
  in_progress boolean,
  delayed boolean,
  current_key text,
  current_name text,
  current_status text,
  progress integer
)
LANGUAGE sql
STABLE
AS $$
  WITH s AS (
    SELECT * FROM app.order_tracking_stages WHERE tenant_id = p_tenant_id AND order_id = p_order_id
  ),
  cur AS (
    SELECT stage_key, name, status FROM s WHERE status NOT IN ('Completed', 'Skipped') ORDER BY sequence LIMIT 1
  ),
  agg AS (
    SELECT
      count(*) FILTER (WHERE status <> 'Skipped')::integer AS counted,
      count(*) FILTER (WHERE status = 'Completed')::integer AS done,
      coalesce(bool_or(status = 'In Progress'), false) AS in_progress,
      coalesce(bool_or(status = 'In Progress' AND expected_hours IS NOT NULL
        AND started_at + expected_hours * interval '1 hour' < now()), false) AS delayed
    FROM s
  )
  SELECT
    agg.counted,
    agg.done,
    agg.in_progress,
    agg.delayed,
    (SELECT stage_key FROM cur),
    (SELECT name FROM cur),
    (SELECT status FROM cur),
    CASE WHEN agg.counted = 0 THEN 0 ELSE round(agg.done * 100.0 / agg.counted)::integer END
  FROM agg;
$$;

REVOKE ALL ON FUNCTION app.order_tracking_metrics(uuid, uuid) FROM PUBLIC;

-- The order's current status from its stages: Completed when every applicable stage is done, In Progress once any
-- stage has moved, otherwise Pending.
CREATE OR REPLACE FUNCTION app.order_tracking_status(p_tenant_id uuid, p_order_id uuid)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN m.counted > 0 AND m.done = m.counted THEN 'Completed'
    WHEN EXISTS (
      SELECT 1 FROM app.order_tracking_stages s
      WHERE s.tenant_id = p_tenant_id AND s.order_id = p_order_id AND s.status <> 'Pending'
    ) THEN 'In Progress'
    ELSE 'Pending'
  END
  FROM app.order_tracking_metrics(p_tenant_id, p_order_id) AS m;
$$;

REVOKE ALL ON FUNCTION app.order_tracking_status(uuid, uuid) FROM PUBLIC;

-- Plain-text summary of a stage used in the history.
CREATE OR REPLACE FUNCTION app.order_stage_snapshot(st app.order_tracking_stages)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT concat_ws(
    ' | ',
    'Status: ' || st.status,
    'Started: ' || coalesce(to_char(st.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"'), 'not recorded'),
    'Completed: ' || coalesce(to_char(st.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"'), 'not recorded'),
    'Expected: ' || coalesce(trim_scale(st.expected_hours)::text || ' hours', 'no SLA'),
    'Assigned: ' || coalesce(nullif(st.assigned_to, ''), 'unassigned'),
    'Remarks: ' || coalesce(nullif(st.notes, ''), 'none'),
    (SELECT string_agg(e.key || ': ' || (e.value #>> '{}'), ' | ' ORDER BY e.key) FROM jsonb_each(st.details) AS e)
  );
$$;

REVOKE ALL ON FUNCTION app.order_stage_snapshot(app.order_tracking_stages) FROM PUBLIC;

-- The invoiced goods with how much of each line is already on active challans (see migration 0038).
CREATE OR REPLACE FUNCTION app.invoice_dispatch_lines(p_tenant_id uuid, p_invoice_id uuid, p_details jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce(
    jsonb_agg(
      l.item || jsonb_build_object(
        'dispatched', trim_scale(coalesce(d.qty, 0))::text,
        'remaining', CASE WHEN l.item ->> 'quantity' IS NULL THEN NULL
          ELSE trim_scale(greatest((l.item ->> 'quantity')::numeric - coalesce(d.qty, 0), 0))::text END
      )
      ORDER BY (l.item ->> 'line')::integer
    ),
    '[]'::jsonb
  )
  FROM (SELECT value AS item FROM jsonb_array_elements(app.invoice_challan_lines(p_details))) AS l
  LEFT JOIN app.challan_dispatched_lines(p_tenant_id, p_invoice_id) AS d ON d.line_no = (l.item ->> 'line')::integer;
$$;

REVOKE ALL ON FUNCTION app.invoice_dispatch_lines(uuid, uuid, jsonb) FROM PUBLIC;

-- Values an order starts with, read from the tax invoice, its lead and the dispatch documents already raised for
-- it. Delivery provider and tracking reference come from the invoice first, then the newest active challan, then
-- the newest active e-way bill's transporter.
CREATE OR REPLACE FUNCTION app.order_invoice_defaults(p_invoice app.tax_invoices, p_lead app.leads)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  courier text := coalesce(app.invoice_detail_value(p_invoice.details, 'Dispatched through'), '');
  tracking text := coalesce(app.invoice_detail_value(p_invoice.details, 'Tracking number'), '');
  courier_source text := CASE WHEN coalesce(app.invoice_detail_value(p_invoice.details, 'Dispatched through'), '') <> '' THEN 'invoice' ELSE '' END;
  tracking_source text := CASE WHEN coalesce(app.invoice_detail_value(p_invoice.details, 'Tracking number'), '') <> '' THEN 'invoice' ELSE '' END;
  ch record;
  wb record;
  buyer_date text := coalesce(app.invoice_detail_value(p_invoice.details, 'Buyer_s order date'), '');
  order_date text := '';
  products text;
  quantities text;
BEGIN
  IF courier = '' OR tracking = '' THEN
    SELECT c.dispatched_through, c.tracking_number INTO ch
    FROM app.delivery_challans AS c
    WHERE c.tenant_id = p_invoice.tenant_id AND c.tax_invoice_id = p_invoice.id AND c.status = 'Created'
      AND (c.dispatched_through <> '' OR c.tracking_number <> '')
    ORDER BY c.challan_number DESC
    LIMIT 1;
    IF FOUND THEN
      IF courier = '' AND ch.dispatched_through <> '' THEN courier := ch.dispatched_through; courier_source := 'challan'; END IF;
      IF tracking = '' AND ch.tracking_number <> '' THEN tracking := ch.tracking_number; tracking_source := 'challan'; END IF;
    END IF;
  END IF;
  IF courier = '' THEN
    SELECT w.transporter_name INTO wb
    FROM app.e_waybills AS w
    WHERE w.tenant_id = p_invoice.tenant_id AND w.tax_invoice_id = p_invoice.id AND w.status = 'Active'
      AND coalesce(w.transporter_name, '') <> ''
    ORDER BY w.e_waybill_number DESC
    LIMIT 1;
    IF FOUND THEN courier := wb.transporter_name; courier_source := 'e-waybill'; END IF;
  END IF;

  IF buyer_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
    BEGIN
      order_date := buyer_date::date::text;
    EXCEPTION WHEN OTHERS THEN
      order_date := '';
    END;
  END IF;

  SELECT left(string_agg(DISTINCT nullif(btrim(ln ->> 'name'), ''), ', '), 1000),
         left(string_agg(nullif(btrim(ln ->> 'quantityText'), ''), ', '), 200)
  INTO products, quantities
  FROM jsonb_array_elements(app.invoice_challan_lines(p_invoice.details)) AS ln;

  RETURN jsonb_build_object(
    'contactPerson', left(coalesce(app.invoice_detail_value(p_invoice.details, 'Contact person'), nullif(btrim(p_lead.first_name || ' ' || p_lead.last_name), ''), ''), 160),
    'contactMobile', left(coalesce(app.invoice_detail_value(p_invoice.details, 'Contact mobile'), nullif(btrim(p_lead.phone), ''), ''), 40),
    'email', left(coalesce(app.invoice_detail_value(p_invoice.details, 'Customer email'), nullif(btrim(p_lead.email), ''), ''), 254),
    'billingAddress', left(coalesce(app.invoice_detail_value(p_invoice.details, 'Billing address'), nullif(btrim(p_lead.address), ''), ''), 500),
    'shippingAddress', left(coalesce(app.invoice_detail_value(p_invoice.details, 'Shipping address'), ''), 500),
    'productDetails', coalesce(products, nullif(app.invoice_detail_value(p_invoice.details, 'Subject'), ''), ''),
    'quantity', coalesce(quantities, ''),
    'courierName', left(courier, 160),
    'trackingNumber', left(tracking, 120),
    'courierSource', courier_source,
    'trackingSource', tracking_source,
    'orderDate', order_date
  );
END;
$$;

REVOKE ALL ON FUNCTION app.order_invoice_defaults(app.tax_invoices, app.leads) FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------
-- JSON output
-- ---------------------------------------------------------------------------------------------------------

-- One order: its fields, progress, stages and (when p_detail) history plus live links to the tax invoice, payment,
-- e-invoices, e-way bills and challans. Returns NULL when the order is unknown.
CREATE OR REPLACE FUNCTION app.order_tracking_json(p_tenant_id uuid, p_order_id uuid, p_detail boolean, p_today date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  inv app.tax_invoices%ROWTYPE;
  ld app.leads%ROWTYPE;
  m record;
  stage_list jsonb;
  paid numeric;
  result jsonb;
BEGIN
  SELECT * INTO o FROM app.order_trackings AS t WHERE t.tenant_id = p_tenant_id AND t.id = p_order_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO inv FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.id = o.tax_invoice_id;
  SELECT * INTO ld FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = o.lead_id;
  SELECT * INTO m FROM app.order_tracking_metrics(p_tenant_id, p_order_id) AS x;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'key', s.stage_key,
        'name', s.name,
        'sequence', s.sequence,
        'required', s.required,
        'status', s.status,
        'expectedHours', s.expected_hours,
        'startedAt', s.started_at,
        'dueAt', s.due_at,
        'completedAt', s.completed_at,
        'assignedTo', s.assigned_to,
        'notes', s.notes,
        'details', s.details,
        'actualHours', CASE WHEN s.started_at IS NULL THEN NULL
          ELSE round((extract(epoch FROM (coalesce(s.completed_at, now()) - s.started_at)) / 3600)::numeric, 2) END,
        'delayHours', CASE WHEN s.started_at IS NULL OR s.expected_hours IS NULL THEN NULL
          ELSE round(greatest(extract(epoch FROM (coalesce(s.completed_at, now()) - s.started_at)) / 3600 - s.expected_hours, 0)::numeric, 2) END
      )
      ORDER BY s.sequence
    ),
    '[]'::jsonb
  )
  INTO stage_list
  FROM app.order_tracking_stages AS s
  WHERE s.tenant_id = p_tenant_id AND s.order_id = p_order_id;

  result := jsonb_build_object(
    'code', o.order_code,
    'status', o.status,
    'orderDate', o.order_date,
    'invoiceDate', o.invoice_date,
    'customerName', o.customer_name,
    'assignedTo', o.assigned_to,
    'contactPerson', o.contact_person,
    'contactMobile', o.contact_mobile,
    'email', o.email,
    'billingAddress', o.billing_address,
    'shippingAddress', o.shipping_address,
    'productDetails', o.product_details,
    'quantity', o.quantity_text,
    'invoiceValue', o.invoice_value::text,
    'currency', o.currency,
    'courierName', o.courier_name,
    'trackingNumber', o.tracking_number,
    'remarks', o.remarks,
    'workflowTemplate', o.workflow_template,
    'workflowVersion', o.workflow_version,
    'startedAt', o.started_at,
    'completedAt', o.completed_at,
    'ownerRef', o.owner_ref,
    'ownerName', o.owner_name,
    'createdAt', o.created_at,
    'updatedAt', o.updated_at,
    'progress', m.progress,
    'delayed', m.delayed,
    'currentStage', CASE WHEN m.current_key IS NULL THEN NULL
      ELSE jsonb_build_object('key', m.current_key, 'name', m.current_name, 'status', m.current_status) END,
    'taxInvoice', jsonb_build_object(
      'code', inv.invoice_code,
      'date', inv.invoice_date,
      'total', inv.total::text,
      'currency', inv.currency,
      'status', inv.status
    ),
    'lead', jsonb_build_object(
      'code', ld.lead_code,
      'name', btrim(ld.first_name || ' ' || ld.last_name),
      'organization', ld.organization,
      'email', ld.email,
      'phone', ld.phone
    ),
    'stages', stage_list
  );

  IF NOT p_detail THEN
    RETURN result;
  END IF;

  SELECT coalesce(sum(p.amount), 0) INTO paid
  FROM app.payments AS p
  WHERE p.tenant_id = p_tenant_id AND p.tax_invoice_id = inv.id AND p.status = 'Received';

  RETURN result || jsonb_build_object(
    'activities', (
      SELECT coalesce(jsonb_agg(a.payload ORDER BY a.seq DESC), '[]'::jsonb)
      FROM (
        SELECT
          x.seq,
          jsonb_build_object(
            'id', x.id,
            'stageKey', x.stage_key,
            'stageName', (
              SELECT s.name FROM app.order_tracking_stages AS s
              WHERE s.tenant_id = x.tenant_id AND s.order_id = x.order_id AND s.stage_key = x.stage_key
            ),
            'action', x.action,
            'previousValue', x.previous_value,
            'newValue', x.new_value,
            'actor', x.actor_name,
            'at', x.created_at
          ) AS payload
        FROM app.order_tracking_activities AS x
        WHERE x.tenant_id = p_tenant_id AND x.order_id = p_order_id
        ORDER BY x.seq DESC
        LIMIT 200
      ) AS a
    ),
    'links', jsonb_build_object(
      'payment', app.invoice_payment_json(inv.total, paid, inv.due_date, p_today),
      'dispatch', app.invoice_dispatch_lines(p_tenant_id, inv.id, inv.details),
      'challans', (
        SELECT coalesce(
          jsonb_agg(
            jsonb_build_object(
              'code', c.challan_code,
              'status', c.status,
              'date', c.challan_date,
              'dispatchedThrough', c.dispatched_through,
              'trackingNumber', c.tracking_number,
              'goods', (
                SELECT string_agg(left(btrim(coalesce(it ->> 'name', '')), 80) || ' x ' || coalesce(it ->> 'quantity', ''), ', ')
                FROM jsonb_array_elements(c.items) AS it
              )
            )
            ORDER BY c.challan_number DESC
          ),
          '[]'::jsonb
        )
        FROM app.delivery_challans AS c
        WHERE c.tenant_id = p_tenant_id AND c.tax_invoice_id = inv.id
      ),
      'eWaybills', (
        SELECT coalesce(
          jsonb_agg(
            jsonb_build_object(
              'code', w.e_waybill_code,
              'status', CASE
                WHEN w.status = 'Cancelled' THEN 'Cancelled'
                WHEN w.valid_until IS NOT NULL AND w.valid_until < p_today THEN 'Expired'
                ELSE 'Active'
              END,
              'ewbNumber', w.ewb_number,
              'validUntil', w.valid_until,
              'transporterName', coalesce(w.transporter_name, ''),
              'vehicleNumber', coalesce(w.vehicle_number, '')
            )
            ORDER BY w.e_waybill_number DESC
          ),
          '[]'::jsonb
        )
        FROM app.e_waybills AS w
        WHERE w.tenant_id = p_tenant_id AND w.tax_invoice_id = inv.id
      ),
      'eInvoices', (
        SELECT coalesce(
          jsonb_agg(
            jsonb_build_object('code', e.e_invoice_code, 'status', e.status, 'ackNumber', coalesce(e.ack_number, ''))
            ORDER BY e.e_invoice_number DESC
          ),
          '[]'::jsonb
        )
        FROM app.e_invoices AS e
        WHERE e.tenant_id = p_tenant_id AND e.tax_invoice_id = inv.id
      )
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION app.order_tracking_json(uuid, uuid, boolean, date) FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.order_today(p_timezone text)
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (now() AT TIME ZONE CASE
    WHEN p_timezone IS NOT NULL AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN p_timezone
    ELSE 'UTC'
  END)::date;
$$;

REVOKE ALL ON FUNCTION app.order_today(text) FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------
-- Workflow RPCs
-- ---------------------------------------------------------------------------------------------------------

-- The saved workflow, or the default one (version 1, not saved) until an administrator saves their own.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_workflow_get(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  w app.order_tracking_workflows%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT * INTO w FROM app.order_tracking_workflows AS x WHERE x.tenant_id = p_tenant_id;
  IF FOUND THEN
    RETURN jsonb_build_object('template', w.template, 'version', w.version, 'stages', w.stages, 'saved', true, 'updatedAt', w.updated_at, 'updatedBy', w.updated_by);
  END IF;
  RETURN jsonb_build_object('template', 'general-business', 'version', 1, 'stages', app.default_order_workflow(), 'saved', false, 'updatedAt', NULL, 'updatedBy', '');
END;
$$;

-- Saves the workflow new orders are created from. Existing orders keep the stages they were created with. The
-- version only advances when the template or stages actually change.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_workflow_save(
  p_tenant_id uuid,
  p_template text,
  p_stages jsonb,
  p_actor text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  normalized jsonb;
  current_row app.order_tracking_workflows%ROWTYPE;
BEGIN
  IF p_tenant_id IS NULL OR p_template IS NULL OR NOT app.valid_order_workflow(p_stages) THEN
    RAISE EXCEPTION 'invalid_workflow' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', t.s ->> 'id',
      'name', btrim(t.s ->> 'name'),
      'sequence', t.n,
      'defaultExpectedHours', t.s -> 'defaultExpectedHours',
      'enabled', t.s -> 'enabled',
      'required', t.s -> 'required'
    )
    ORDER BY t.n
  )
  INTO normalized
  FROM jsonb_array_elements(p_stages) WITH ORDINALITY AS t (s, n);

  PERFORM pg_advisory_xact_lock(hashtextextended('app.order_tracking_workflows:' || p_tenant_id::text, 0));
  SELECT * INTO current_row FROM app.order_tracking_workflows AS x WHERE x.tenant_id = p_tenant_id;

  IF FOUND AND current_row.template = p_template AND current_row.stages = normalized THEN
    RETURN jsonb_build_object('template', current_row.template, 'version', current_row.version, 'stages', current_row.stages, 'saved', true, 'updatedAt', current_row.updated_at, 'updatedBy', current_row.updated_by);
  END IF;
  IF NOT FOUND AND p_template = 'general-business' AND normalized = app.default_order_workflow() THEN
    RETURN jsonb_build_object('template', 'general-business', 'version', 1, 'stages', normalized, 'saved', false, 'updatedAt', NULL, 'updatedBy', '');
  END IF;

  INSERT INTO app.order_tracking_workflows AS w (tenant_id, template, version, stages, updated_by)
  VALUES (p_tenant_id, p_template, 2, normalized, left(coalesce(p_actor, ''), 254))
  ON CONFLICT (tenant_id) DO UPDATE
    SET template = EXCLUDED.template,
        version = w.version + 1,
        stages = EXCLUDED.stages,
        updated_by = EXCLUDED.updated_by,
        updated_at = now()
  RETURNING * INTO current_row;

  RETURN jsonb_build_object('template', current_row.template, 'version', current_row.version, 'stages', current_row.stages, 'saved', true, 'updatedAt', current_row.updated_at, 'updatedBy', current_row.updated_by);
END;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Issued tax invoices that can become an order, and the form data read from the chosen invoice
-- ---------------------------------------------------------------------------------------------------------

-- Issued tax invoices without an order. Filters: search (invoice number, lead ID, customer, lead contact, goods), leadCode.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_eligible_invoices(
  p_tenant_id uuid,
  p_filters jsonb,
  p_limit integer,
  p_offset integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  filters jsonb := coalesce(p_filters, '{}'::jsonb);
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  f_lead text := nullif(filters ->> 'leadCode', '');
  row_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH filtered AS (
    SELECT
      ti.id,
      ti.invoice_code,
      ti.invoice_number,
      ti.customer_name,
      ti.invoice_date,
      ti.total,
      ti.currency,
      ti.created_at,
      (SELECT string_agg(DISTINCT nullif(btrim(ln ->> 'name'), ''), ', ') FROM jsonb_array_elements(app.invoice_challan_lines(ti.details)) AS ln) AS products,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      l.email AS lead_email
    FROM app.tax_invoices AS ti
    JOIN app.leads AS l ON l.tenant_id = ti.tenant_id AND l.id = ti.lead_id
    WHERE ti.tenant_id = p_tenant_id
      AND ti.status = 'Issued'
      AND NOT EXISTS (SELECT 1 FROM app.order_trackings AS o WHERE o.tenant_id = ti.tenant_id AND o.tax_invoice_id = ti.id)
      AND (f_lead IS NULL OR l.lead_code = f_lead)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t (term)
        WHERE NOT (
          ti.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR ti.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.organization ILIKE '%' || app.escape_like(t.term) || '%'
          OR l.email ILIKE '%' || app.escape_like(t.term) || '%'
          OR (l.first_name || ' ' || l.last_name) ILIKE '%' || app.escape_like(t.term) || '%'
          OR coalesce(ti.details::text, '') ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'items', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'code', pg.invoice_code,
            'leadCode', pg.lead_code,
            'leadName', btrim(pg.lead_first || ' ' || pg.lead_last),
            'leadOrganization', pg.lead_org,
            'leadEmail', pg.lead_email,
            'customerName', pg.customer_name,
            'invoiceDate', pg.invoice_date,
            'total', pg.total::text,
            'currency', pg.currency,
            'products', coalesce(pg.products, '')
          )
          ORDER BY pg.created_at DESC, pg.invoice_number DESC
        ),
        '[]'::jsonb
      )
      FROM (
        SELECT * FROM filtered ORDER BY created_at DESC, invoice_number DESC
        LIMIT row_limit OFFSET row_offset
      ) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- Everything the order form needs once an invoice is chosen. Returns NULL when the invoice is unknown.
-- Raises invoice_not_issued for a cancelled invoice. existingOrder is set when the invoice already has an order.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_prefill(
  p_tenant_id uuid,
  p_invoice_code text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  inv app.tax_invoices%ROWTYPE;
  ld app.leads%ROWTYPE;
  workflow jsonb;
  today date;
BEGIN
  IF p_tenant_id IS NULL OR p_invoice_code IS NULL THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  today := app.order_today(p_timezone);

  SELECT * INTO inv FROM app.tax_invoices AS ti WHERE ti.tenant_id = p_tenant_id AND ti.invoice_code = p_invoice_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF inv.status <> 'Issued' THEN
    RAISE EXCEPTION 'invoice_not_issued' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO ld FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = inv.lead_id;
  workflow := public.tenant_order_tracking_workflow_get(p_tenant_id);

  RETURN jsonb_build_object(
    'invoice', jsonb_build_object(
      'code', inv.invoice_code,
      'date', inv.invoice_date,
      'dueDate', inv.due_date,
      'status', inv.status,
      'customerName', inv.customer_name,
      'total', inv.total::text,
      'currency', inv.currency
    ),
    'lead', jsonb_build_object(
      'code', ld.lead_code,
      'name', btrim(ld.first_name || ' ' || ld.last_name),
      'organization', ld.organization,
      'email', ld.email,
      'phone', ld.phone,
      'address', ld.address
    ),
    'details', app.order_invoice_defaults(inv, ld),
    'today', today,
    'workflow', workflow,
    'existingOrder', (SELECT o.order_code FROM app.order_trackings AS o WHERE o.tenant_id = p_tenant_id AND o.tax_invoice_id = inv.id),
    'links', jsonb_build_object(
      'challans', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('code', c.challan_code, 'status', c.status, 'date', c.challan_date) ORDER BY c.challan_number DESC), '[]'::jsonb)
        FROM app.delivery_challans AS c WHERE c.tenant_id = p_tenant_id AND c.tax_invoice_id = inv.id
      ),
      'eWaybills', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('code', w.e_waybill_code, 'status', w.status) ORDER BY w.e_waybill_number DESC), '[]'::jsonb)
        FROM app.e_waybills AS w WHERE w.tenant_id = p_tenant_id AND w.tax_invoice_id = inv.id
      ),
      'eInvoices', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('code', e.e_invoice_code, 'status', e.status) ORDER BY e.e_invoice_number DESC), '[]'::jsonb)
        FROM app.e_invoices AS e WHERE e.tenant_id = p_tenant_id AND e.tax_invoice_id = inv.id
      )
    )
  );
END;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Create
-- ---------------------------------------------------------------------------------------------------------

-- Creates the order tracking record for an Issued tax invoice. Returns NULL when the invoice is unknown.
-- Payload: taxInvoiceCode, orderDate, assignedTo, courierName, trackingNumber, remarks, stages [{id, included,
-- expectedHours}]. Stage names, order and required flags always come from the saved workflow; the payload can only
-- leave optional stages out and set expected hours.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_create(
  p_tenant_id uuid,
  p_owner_ref text,
  p_owner_name text,
  p_payload jsonb,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  inv app.tax_invoices%ROWTYPE;
  ld app.leads%ROWTYPE;
  workflow jsonb;
  defaults jsonb;
  today date;
  order_date date;
  next_number bigint;
  created app.order_trackings%ROWTYPE;
  stage_row record;
  wanted jsonb;
  stage_pos integer := 0;
  hours numeric;
  courier text;
  tracking text;
  assigned text := btrim(coalesce(p_payload ->> 'assignedTo', ''));
  remark text := btrim(coalesce(p_payload ->> 'remarks', ''));
BEGIN
  IF p_tenant_id IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(coalesce(p_payload -> 'stages', '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM platform.tenants WHERE id = p_tenant_id AND status <> 'suspended';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  today := app.order_today(p_timezone);

  BEGIN
    order_date := (p_payload ->> 'orderDate')::date;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'invalid_order_date' USING ERRCODE = '22023';
  END;
  IF order_date IS NULL OR order_date > today THEN
    RAISE EXCEPTION 'invalid_order_date' USING ERRCODE = '22023';
  END IF;
  IF char_length(assigned) > 120 OR char_length(remark) > 2000 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO inv
  FROM app.tax_invoices AS ti
  WHERE ti.tenant_id = p_tenant_id AND ti.invoice_code = p_payload ->> 'taxInvoiceCode'
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  IF inv.status <> 'Issued' THEN
    RAISE EXCEPTION 'invoice_not_issued' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM app.order_trackings AS o WHERE o.tenant_id = p_tenant_id AND o.tax_invoice_id = inv.id) THEN
    RAISE EXCEPTION 'order_exists' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO ld FROM app.leads AS l WHERE l.tenant_id = p_tenant_id AND l.id = inv.lead_id;
  defaults := app.order_invoice_defaults(inv, ld);
  workflow := public.tenant_order_tracking_workflow_get(p_tenant_id);

  -- Every stage named in the payload must exist in the saved workflow and be enabled.
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(coalesce(p_payload -> 'stages', '[]'::jsonb)) AS w
    WHERE jsonb_typeof(w) <> 'object'
      OR NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(workflow -> 'stages') AS d
        WHERE d ->> 'id' = w ->> 'id' AND (d ->> 'enabled')::boolean
      )
  ) THEN
    RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
  END IF;

  courier := btrim(coalesce(p_payload ->> 'courierName', defaults ->> 'courierName', ''));
  tracking := btrim(coalesce(p_payload ->> 'trackingNumber', defaults ->> 'trackingNumber', ''));
  IF char_length(courier) > 160 OR char_length(tracking) > 120 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('app.order_trackings:' || p_tenant_id::text, 0));
  SELECT coalesce(max(order_number), 0) + 1 INTO next_number FROM app.order_trackings WHERE tenant_id = p_tenant_id;

  INSERT INTO app.order_trackings (
    tenant_id, order_number, tax_invoice_id, lead_id, invoice_code, customer_name, invoice_date, order_date,
    assigned_to, contact_person, contact_mobile, email, billing_address, shipping_address, product_details,
    quantity_text, invoice_value, currency, courier_name, tracking_number, remarks, workflow_template,
    workflow_version, owner_ref, owner_name
  )
  VALUES (
    p_tenant_id, next_number, inv.id, inv.lead_id, inv.invoice_code, inv.customer_name, inv.invoice_date, order_date,
    assigned, defaults ->> 'contactPerson', defaults ->> 'contactMobile', defaults ->> 'email',
    defaults ->> 'billingAddress', defaults ->> 'shippingAddress', defaults ->> 'productDetails',
    defaults ->> 'quantity', inv.total, inv.currency, courier, tracking, remark, workflow ->> 'template',
    (workflow ->> 'version')::integer, p_owner_ref, p_owner_name
  )
  RETURNING * INTO created;

  FOR stage_row IN
    SELECT d.value AS def FROM jsonb_array_elements(workflow -> 'stages') WITH ORDINALITY AS d (value, n)
    WHERE (d.value ->> 'enabled')::boolean
    ORDER BY d.n
  LOOP
    wanted := (
      SELECT w FROM jsonb_array_elements(coalesce(p_payload -> 'stages', '[]'::jsonb)) AS w
      WHERE w ->> 'id' = stage_row.def ->> 'id' LIMIT 1
    );
    IF NOT (stage_row.def ->> 'required')::boolean AND wanted IS NOT NULL AND wanted -> 'included' = 'false'::jsonb THEN
      CONTINUE;
    END IF;
    hours := NULL;
    IF wanted IS NOT NULL AND wanted ? 'expectedHours' THEN
      IF jsonb_typeof(wanted -> 'expectedHours') = 'number' THEN
        hours := (wanted ->> 'expectedHours')::numeric;
      ELSIF jsonb_typeof(wanted -> 'expectedHours') <> 'null' THEN
        RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(stage_row.def -> 'defaultExpectedHours') = 'number' THEN
      hours := (stage_row.def ->> 'defaultExpectedHours')::numeric;
    END IF;
    IF hours IS NOT NULL AND (hours <= 0 OR hours > 8760) THEN
      RAISE EXCEPTION 'invalid_order_stages' USING ERRCODE = '22023';
    END IF;
    stage_pos := stage_pos + 1;
    INSERT INTO app.order_tracking_stages (tenant_id, order_id, stage_key, name, sequence, required, expected_hours)
    VALUES (
      p_tenant_id, created.id, stage_row.def ->> 'id', btrim(stage_row.def ->> 'name'), stage_pos,
      (stage_row.def ->> 'required')::boolean, hours
    );
  END LOOP;

  INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, new_value, actor_name)
  VALUES (p_tenant_id, created.id, 'Order tracking created from tax invoice', inv.invoice_code, p_owner_name);

  RETURN app.order_tracking_json(p_tenant_id, created.id, true, today);
END;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Read: list and detail
-- ---------------------------------------------------------------------------------------------------------

-- Server-side search, filters, sorting, summary and paging.
-- Filters: search, status, workflowVersion, currentStage, assignedTo ('unassigned' for none), delay (Delayed |
-- Within SLA | Not started), orderFrom/orderTo, invoiceFrom/invoiceTo, completedFrom/completedTo, courier, tracking,
-- progressMin/progressMax, stageKey with stageStatus (Pending | In Progress | Completed | Delayed | Not Applicable),
-- leadCode, invoiceCode, sortBy (orderDate | progress | status | invoice | customer | code), sortDir (asc | desc).
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_query(
  p_tenant_id uuid,
  p_filters jsonb,
  p_limit integer,
  p_offset integer,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  filters jsonb := coalesce(p_filters, '{}'::jsonb);
  f_search text := nullif(btrim(coalesce(filters ->> 'search', '')), '');
  terms text[];
  f_status text := nullif(filters ->> 'status', '');
  f_version integer := nullif(filters ->> 'workflowVersion', '')::integer;
  f_current text := nullif(filters ->> 'currentStage', '');
  f_assigned text := nullif(filters ->> 'assignedTo', '');
  f_delay text := nullif(filters ->> 'delay', '');
  f_order_from date := nullif(filters ->> 'orderFrom', '')::date;
  f_order_to date := nullif(filters ->> 'orderTo', '')::date;
  f_invoice_from date := nullif(filters ->> 'invoiceFrom', '')::date;
  f_invoice_to date := nullif(filters ->> 'invoiceTo', '')::date;
  f_done_from date := nullif(filters ->> 'completedFrom', '')::date;
  f_done_to date := nullif(filters ->> 'completedTo', '')::date;
  f_courier text := nullif(btrim(coalesce(filters ->> 'courier', '')), '');
  f_tracking text := nullif(btrim(coalesce(filters ->> 'tracking', '')), '');
  f_min integer := nullif(filters ->> 'progressMin', '')::integer;
  f_max integer := nullif(filters ->> 'progressMax', '')::integer;
  f_stage text := nullif(filters ->> 'stageKey', '');
  f_stage_status text := nullif(filters ->> 'stageStatus', '');
  f_lead text := nullif(filters ->> 'leadCode', '');
  f_invoice text := nullif(filters ->> 'invoiceCode', '');
  f_sort text := coalesce(nullif(filters ->> 'sortBy', ''), 'orderDate');
  f_dir text := CASE WHEN filters ->> 'sortDir' = 'asc' THEN 'asc' ELSE 'desc' END;
  row_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  row_offset integer := greatest(coalesce(p_offset, 0), 0);
  today date;
  result jsonb;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'invalid_tenant' USING ERRCODE = '22023';
  END IF;
  IF f_sort NOT IN ('orderDate', 'progress', 'status', 'invoice', 'customer', 'code') THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  today := app.order_today(p_timezone);
  terms := CASE
    WHEN f_search IS NULL THEN ARRAY[]::text[]
    ELSE (regexp_split_to_array(f_search, '\s+'))[1:6]
  END;

  WITH base AS (
    SELECT
      o.*,
      l.lead_code,
      l.first_name AS lead_first,
      l.last_name AS lead_last,
      l.organization AS lead_org,
      m.in_progress,
      m.delayed,
      m.current_key,
      m.progress
    FROM app.order_trackings AS o
    JOIN app.leads AS l ON l.tenant_id = o.tenant_id AND l.id = o.lead_id
    CROSS JOIN LATERAL app.order_tracking_metrics(o.tenant_id, o.id) AS m
    WHERE o.tenant_id = p_tenant_id
  ),
  filtered AS (
    SELECT b.*
    FROM base AS b
    WHERE (f_status IS NULL OR b.status = f_status)
      AND (f_version IS NULL OR b.workflow_version = f_version)
      AND (f_current IS NULL OR b.current_key = f_current)
      AND (f_assigned IS NULL OR (f_assigned = 'unassigned' AND b.assigned_to = '') OR b.assigned_to = f_assigned)
      AND (f_delay IS NULL
        OR (f_delay = 'Delayed' AND b.delayed)
        OR (f_delay = 'Within SLA' AND b.in_progress AND NOT b.delayed)
        OR (f_delay = 'Not started' AND b.status = 'Pending'))
      AND (f_order_from IS NULL OR b.order_date >= f_order_from)
      AND (f_order_to IS NULL OR b.order_date <= f_order_to)
      AND (f_invoice_from IS NULL OR b.invoice_date >= f_invoice_from)
      AND (f_invoice_to IS NULL OR b.invoice_date <= f_invoice_to)
      AND (f_done_from IS NULL OR (b.completed_at IS NOT NULL AND (b.completed_at AT TIME ZONE 'UTC')::date >= f_done_from))
      AND (f_done_to IS NULL OR (b.completed_at IS NOT NULL AND (b.completed_at AT TIME ZONE 'UTC')::date <= f_done_to))
      AND (f_courier IS NULL OR b.courier_name ILIKE '%' || app.escape_like(f_courier) || '%')
      AND (f_tracking IS NULL OR b.tracking_number ILIKE '%' || app.escape_like(f_tracking) || '%')
      AND (f_min IS NULL OR b.progress >= f_min)
      AND (f_max IS NULL OR b.progress <= f_max)
      AND (f_lead IS NULL OR b.lead_code = f_lead)
      AND (f_invoice IS NULL OR b.invoice_code = f_invoice)
      AND (f_stage IS NULL OR f_stage_status IS NULL OR CASE f_stage_status
        WHEN 'Not Applicable' THEN NOT EXISTS (
          SELECT 1 FROM app.order_tracking_stages AS s
          WHERE s.tenant_id = b.tenant_id AND s.order_id = b.id AND s.stage_key = f_stage AND s.status <> 'Skipped'
        )
        WHEN 'Delayed' THEN EXISTS (
          SELECT 1 FROM app.order_tracking_stages AS s
          WHERE s.tenant_id = b.tenant_id AND s.order_id = b.id AND s.stage_key = f_stage AND s.status = 'In Progress'
            AND s.expected_hours IS NOT NULL AND s.started_at + s.expected_hours * interval '1 hour' < now()
        )
        ELSE EXISTS (
          SELECT 1 FROM app.order_tracking_stages AS s
          WHERE s.tenant_id = b.tenant_id AND s.order_id = b.id AND s.stage_key = f_stage AND s.status = f_stage_status
        )
      END)
      AND NOT EXISTS (
        SELECT 1 FROM unnest(terms) AS t (term)
        WHERE NOT (
          b.order_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.invoice_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_code ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.customer_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.lead_org ILIKE '%' || app.escape_like(t.term) || '%'
          OR (b.lead_first || ' ' || b.lead_last) ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.contact_person ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.contact_mobile ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.email ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.product_details ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.courier_name ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.tracking_number ILIKE '%' || app.escape_like(t.term) || '%'
          OR b.assigned_to ILIKE '%' || app.escape_like(t.term) || '%'
        )
      )
  ),
  ordered AS (
    SELECT
      f.id,
      row_number() OVER (
        ORDER BY
          CASE WHEN f_sort = 'orderDate' AND f_dir = 'asc' THEN f.order_date END ASC,
          CASE WHEN f_sort = 'orderDate' AND f_dir = 'desc' THEN f.order_date END DESC,
          CASE WHEN f_sort = 'progress' AND f_dir = 'asc' THEN f.progress END ASC,
          CASE WHEN f_sort = 'progress' AND f_dir = 'desc' THEN f.progress END DESC,
          CASE WHEN f_sort = 'status' AND f_dir = 'asc' THEN f.status END ASC,
          CASE WHEN f_sort = 'status' AND f_dir = 'desc' THEN f.status END DESC,
          CASE WHEN f_sort = 'invoice' AND f_dir = 'asc' THEN f.invoice_code END ASC,
          CASE WHEN f_sort = 'invoice' AND f_dir = 'desc' THEN f.invoice_code END DESC,
          CASE WHEN f_sort = 'customer' AND f_dir = 'asc' THEN lower(f.customer_name) END ASC,
          CASE WHEN f_sort = 'customer' AND f_dir = 'desc' THEN lower(f.customer_name) END DESC,
          CASE WHEN f_sort = 'code' AND f_dir = 'asc' THEN f.order_number END ASC,
          CASE WHEN f_sort = 'code' AND f_dir = 'desc' THEN f.order_number END DESC,
          f.order_number DESC
      ) AS rn
    FROM filtered AS f
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'summary', jsonb_build_object(
      'pending', (SELECT count(*) FROM filtered WHERE status = 'Pending'),
      'inProgress', (SELECT count(*) FROM filtered WHERE status = 'In Progress'),
      'completed', (SELECT count(*) FROM filtered WHERE status = 'Completed'),
      'delayed', (SELECT count(*) FROM filtered WHERE delayed)
    ),
    'filterOptions', jsonb_build_object(
      'workflowVersions', (
        SELECT coalesce(jsonb_agg(v ORDER BY v), '[]'::jsonb)
        FROM (SELECT DISTINCT workflow_version AS v FROM base) AS x
      ),
      'assignees', (
        SELECT coalesce(jsonb_agg(a ORDER BY a), '[]'::jsonb)
        FROM (SELECT DISTINCT assigned_to AS a FROM base WHERE assigned_to <> '') AS x
      ),
      'stages', (
        SELECT coalesce(jsonb_agg(jsonb_build_object('key', k, 'name', n) ORDER BY seq, k), '[]'::jsonb)
        FROM (
          SELECT s.stage_key AS k, max(s.name) AS n, min(s.sequence) AS seq
          FROM app.order_tracking_stages AS s
          WHERE s.tenant_id = p_tenant_id
          GROUP BY s.stage_key
        ) AS x
      )
    ),
    'items', (
      SELECT coalesce(jsonb_agg(app.order_tracking_json(p_tenant_id, pg.id, false, today) ORDER BY pg.rn), '[]'::jsonb)
      FROM (SELECT id, rn FROM ordered WHERE rn > row_offset AND rn <= row_offset + row_limit) AS pg
    )
  )
  INTO result;
  RETURN result;
END;
$$;

-- One order with history and live links. Returns NULL when the code is unknown.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_get(
  p_tenant_id uuid,
  p_code text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  target_id uuid;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);
  SELECT o.id INTO target_id FROM app.order_trackings AS o WHERE o.tenant_id = p_tenant_id AND o.order_code = p_code;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN app.order_tracking_json(p_tenant_id, target_id, true, app.order_today(p_timezone));
END;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Updates
-- ---------------------------------------------------------------------------------------------------------

-- Updates one stage. Returns NULL when the order or stage is unknown.
-- Payload (all optional except status): status (Pending | In Progress | Completed | Skipped), startedAt, completedAt
-- (ISO timestamps), expectedHours (number or null), assignedTo, notes, details (flat object of short text values),
-- confirmReopen (required to move a stage back while later stages have progressed).
-- Rules: a stage can start or complete only when every earlier stage is Completed or Skipped; only a Pending optional
-- stage can be Skipped; start and completion times are required for the matching status, cannot be in the future
-- and completion cannot precede the start; Pending clears both times. Delivery provider and tracking reference
-- details keep the order's own fields in step. The order status, start and completion times follow its stages.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_stage_update(
  p_tenant_id uuid,
  p_code text,
  p_stage_key text,
  p_payload jsonb,
  p_actor text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  st app.order_tracking_stages%ROWTYPE;
  changed app.order_tracking_stages%ROWTYPE;
  new_status text := p_payload ->> 'status';
  new_started timestamptz;
  new_completed timestamptz;
  new_hours numeric;
  new_assigned text;
  new_notes text;
  new_details jsonb;
  confirm boolean := coalesce(p_payload ->> 'confirmReopen', 'false') = 'true';
  before_snapshot text;
  after_snapshot text;
  order_status text;
  first_start timestamptz;
  last_done timestamptz;
  new_courier text;
  new_tracking text;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_stage_key IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
     OR new_status IS NULL OR new_status NOT IN ('Pending', 'In Progress', 'Completed', 'Skipped')
     OR char_length(btrim(coalesce(p_actor, ''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO o FROM app.order_trackings AS t WHERE t.tenant_id = p_tenant_id AND t.order_code = p_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO st FROM app.order_tracking_stages AS s
  WHERE s.tenant_id = p_tenant_id AND s.order_id = o.id AND s.stage_key = p_stage_key FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  before_snapshot := app.order_stage_snapshot(st);

  new_assigned := CASE WHEN p_payload ? 'assignedTo' THEN btrim(coalesce(p_payload ->> 'assignedTo', '')) ELSE st.assigned_to END;
  new_notes := CASE WHEN p_payload ? 'notes' THEN btrim(coalesce(p_payload ->> 'notes', '')) ELSE st.notes END;
  new_details := CASE WHEN p_payload ? 'details' THEN p_payload -> 'details' ELSE st.details END;
  IF char_length(new_assigned) > 120 OR char_length(new_notes) > 1200 OR NOT app.valid_order_stage_details(new_details) THEN
    RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
  END IF;
  IF p_payload ? 'expectedHours' THEN
    IF jsonb_typeof(p_payload -> 'expectedHours') = 'null' THEN
      new_hours := NULL;
    ELSIF jsonb_typeof(p_payload -> 'expectedHours') = 'number' THEN
      new_hours := (p_payload ->> 'expectedHours')::numeric;
      IF new_hours <= 0 OR new_hours > 8760 THEN
        RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
    END IF;
  ELSE
    new_hours := st.expected_hours;
  END IF;

  IF new_status = 'Skipped' THEN
    IF st.required THEN
      RAISE EXCEPTION 'stage_required' USING ERRCODE = '23514';
    END IF;
    IF st.status <> 'Pending' THEN
      RAISE EXCEPTION 'invalid_stage_transition' USING ERRCODE = '23514';
    END IF;
    new_started := NULL;
    new_completed := NULL;
  ELSE
    BEGIN
      new_started := CASE WHEN new_status = 'Pending' THEN NULL ELSE (p_payload ->> 'startedAt')::timestamptz END;
      new_completed := CASE WHEN new_status = 'Completed' THEN (p_payload ->> 'completedAt')::timestamptz ELSE NULL END;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'invalid_stage_times' USING ERRCODE = '22023';
    END;
    IF new_status <> 'Pending' AND new_started IS NULL THEN
      RAISE EXCEPTION 'invalid_stage_times' USING ERRCODE = '22023';
    END IF;
    IF new_status = 'Completed' AND (new_completed IS NULL OR new_completed < new_started) THEN
      RAISE EXCEPTION 'invalid_stage_times' USING ERRCODE = '22023';
    END IF;
    IF new_started > now() + interval '5 minutes' OR new_completed > now() + interval '5 minutes' THEN
      RAISE EXCEPTION 'stage_time_in_future' USING ERRCODE = '23514';
    END IF;
    IF new_status IN ('In Progress', 'Completed') AND EXISTS (
      SELECT 1 FROM app.order_tracking_stages AS e
      WHERE e.tenant_id = p_tenant_id AND e.order_id = o.id AND e.sequence < st.sequence
        AND e.status NOT IN ('Completed', 'Skipped')
    ) THEN
      RAISE EXCEPTION 'previous_stage_incomplete' USING ERRCODE = '23514';
    END IF;
    IF new_status <> 'Completed' AND EXISTS (
      SELECT 1 FROM app.order_tracking_stages AS e
      WHERE e.tenant_id = p_tenant_id AND e.order_id = o.id AND e.sequence > st.sequence
        AND e.status IN ('In Progress', 'Completed')
    ) AND NOT confirm THEN
      RAISE EXCEPTION 'reopen_confirmation_required' USING ERRCODE = '23514';
    END IF;
  END IF;

  UPDATE app.order_tracking_stages AS s
  SET status = new_status,
      started_at = new_started,
      completed_at = new_completed,
      expected_hours = new_hours,
      due_at = CASE WHEN new_started IS NOT NULL AND new_hours IS NOT NULL THEN new_started + new_hours * interval '1 hour' END,
      assigned_to = new_assigned,
      notes = new_notes,
      details = new_details,
      updated_at = now()
  WHERE s.id = st.id
  RETURNING s.* INTO changed;

  after_snapshot := app.order_stage_snapshot(changed);
  IF after_snapshot IS DISTINCT FROM before_snapshot THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, stage_key, action, previous_value, new_value, actor_name)
    VALUES (
      p_tenant_id, o.id, st.stage_key,
      CASE
        WHEN st.status = 'Completed' AND new_status <> 'Completed' THEN 'Stage reopened'
        WHEN st.status = 'Pending' AND new_status = 'Skipped' THEN 'Optional stage skipped'
        WHEN st.status <> new_status THEN 'Stage status changed'
        ELSE 'Stage details updated'
      END,
      before_snapshot, after_snapshot, btrim(p_actor)
    );
  END IF;

  -- Delivery provider and tracking reference recorded on a stage keep the order's own fields in step.
  new_courier := coalesce(nullif(btrim(new_details ->> 'courierName'), ''), o.courier_name);
  new_tracking := coalesce(nullif(btrim(new_details ->> 'trackingNumber'), ''), o.tracking_number);
  IF new_courier <> o.courier_name OR new_tracking <> o.tracking_number THEN
    IF char_length(new_courier) > 160 OR char_length(new_tracking) > 120 THEN
      RAISE EXCEPTION 'invalid_stage_update' USING ERRCODE = '22023';
    END IF;
    UPDATE app.order_trackings SET courier_name = new_courier, tracking_number = new_tracking, updated_at = now()
    WHERE id = o.id;
  END IF;

  order_status := app.order_tracking_status(p_tenant_id, o.id);
  SELECT min(s.started_at), max(s.completed_at) INTO first_start, last_done
  FROM app.order_tracking_stages AS s WHERE s.tenant_id = p_tenant_id AND s.order_id = o.id;
  UPDATE app.order_trackings
  SET status = order_status,
      started_at = first_start,
      completed_at = CASE WHEN order_status = 'Completed' THEN coalesce(last_done, now()) END,
      updated_at = now()
  WHERE id = o.id;
  IF order_status = 'Completed' AND o.status <> 'Completed' THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Order completed', o.status, order_status, btrim(p_actor));
  ELSIF o.status = 'Completed' AND order_status <> 'Completed' THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Order reopened', o.status, order_status, btrim(p_actor));
  END IF;

  RETURN app.order_tracking_json(p_tenant_id, o.id, true, app.order_today(p_timezone));
END;
$$;

-- Updates the order's own fields: assignedTo, courierName, trackingNumber, remarks (each optional). Returns NULL
-- when the code is unknown. Every change is written to the order history.
CREATE OR REPLACE FUNCTION public.tenant_order_tracking_update(
  p_tenant_id uuid,
  p_code text,
  p_payload jsonb,
  p_actor text,
  p_timezone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  o app.order_trackings%ROWTYPE;
  new_assigned text;
  new_courier text;
  new_tracking text;
  new_remarks text;
BEGIN
  IF p_tenant_id IS NULL OR p_code IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object'
     OR char_length(btrim(coalesce(p_actor, ''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO o FROM app.order_trackings AS t WHERE t.tenant_id = p_tenant_id AND t.order_code = p_code FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  new_assigned := CASE WHEN p_payload ? 'assignedTo' THEN btrim(coalesce(p_payload ->> 'assignedTo', '')) ELSE o.assigned_to END;
  new_courier := CASE WHEN p_payload ? 'courierName' THEN btrim(coalesce(p_payload ->> 'courierName', '')) ELSE o.courier_name END;
  new_tracking := CASE WHEN p_payload ? 'trackingNumber' THEN btrim(coalesce(p_payload ->> 'trackingNumber', '')) ELSE o.tracking_number END;
  new_remarks := CASE WHEN p_payload ? 'remarks' THEN btrim(coalesce(p_payload ->> 'remarks', '')) ELSE o.remarks END;
  IF char_length(new_assigned) > 120 OR char_length(new_courier) > 160 OR char_length(new_tracking) > 120
     OR char_length(new_remarks) > 2000 THEN
    RAISE EXCEPTION 'invalid_order' USING ERRCODE = '22023';
  END IF;

  IF new_assigned <> o.assigned_to THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Order assignment changed', coalesce(nullif(o.assigned_to, ''), 'Unassigned'), coalesce(nullif(new_assigned, ''), 'Unassigned'), btrim(p_actor));
  END IF;
  IF new_courier <> o.courier_name THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Delivery provider changed', o.courier_name, new_courier, btrim(p_actor));
  END IF;
  IF new_tracking <> o.tracking_number THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Tracking reference changed', o.tracking_number, new_tracking, btrim(p_actor));
  END IF;
  IF new_remarks <> o.remarks THEN
    INSERT INTO app.order_tracking_activities (tenant_id, order_id, action, previous_value, new_value, actor_name)
    VALUES (p_tenant_id, o.id, 'Order remarks updated', o.remarks, new_remarks, btrim(p_actor));
  END IF;

  UPDATE app.order_trackings
  SET assigned_to = new_assigned, courier_name = new_courier, tracking_number = new_tracking, remarks = new_remarks,
      updated_at = now()
  WHERE id = o.id;

  RETURN app.order_tracking_json(p_tenant_id, o.id, true, app.order_today(p_timezone));
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_order_tracking_workflow_get(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_workflow_save(uuid, text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_eligible_invoices(uuid, jsonb, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_prefill(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_create(uuid, text, text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_query(uuid, jsonb, integer, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_get(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_stage_update(uuid, text, text, jsonb, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tenant_order_tracking_update(uuid, text, jsonb, text, text) FROM PUBLIC;

DO $$
DECLARE
  signature text;
  signatures text[] := ARRAY[
    'public.tenant_order_tracking_workflow_get(uuid)',
    'public.tenant_order_tracking_workflow_save(uuid, text, jsonb, text)',
    'public.tenant_order_tracking_eligible_invoices(uuid, jsonb, integer, integer)',
    'public.tenant_order_tracking_prefill(uuid, text, text)',
    'public.tenant_order_tracking_create(uuid, text, text, jsonb, text)',
    'public.tenant_order_tracking_query(uuid, jsonb, integer, integer, text)',
    'public.tenant_order_tracking_get(uuid, text, text)',
    'public.tenant_order_tracking_stage_update(uuid, text, text, jsonb, text, text)',
    'public.tenant_order_tracking_update(uuid, text, jsonb, text, text)'
  ];
  tables text[] := ARRAY[
    'app.order_tracking_workflows', 'app.order_trackings', 'app.order_tracking_stages', 'app.order_tracking_activities'
  ];
  table_name text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    FOREACH table_name IN ARRAY tables LOOP
      EXECUTE 'REVOKE ALL ON ' || table_name || ' FROM anon';
    END LOOP;
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH table_name IN ARRAY tables LOOP
      EXECUTE 'REVOKE ALL ON ' || table_name || ' FROM authenticated';
    END LOOP;
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM authenticated';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    FOREACH signature IN ARRAY signatures LOOP
      EXECUTE 'GRANT EXECUTE ON FUNCTION ' || signature || ' TO service_role';
    END LOOP;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.tenant_lead_journey(
  p_tenant_id uuid,
  p_lead_code text,
  p_timezone text,
  p_include_documents boolean,
  p_include_operations boolean,
  p_include_payments boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = app, platform, pg_temp
AS $$
DECLARE
  per_kind constant integer := 200;
  lead_row app.leads%ROWTYPE;
  tz text := 'UTC';
  today date;
  c_outreach integer := 0;
  c_quotations integer := 0;
  c_proformas integer := 0;
  c_invoices integer := 0;
  c_issued integer := 0;
  c_payments integer := 0;
  c_e_invoices integer := 0;
  c_e_waybills integer := 0;
  c_challans integer := 0;
  c_orders integer := 0;
  money_summary jsonb := 'null'::jsonb;
  events jsonb;
BEGIN
  IF p_tenant_id IS NULL OR p_lead_code IS NULL THEN
    RAISE EXCEPTION 'invalid_lead' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.tenant_id', p_tenant_id::text, true);

  SELECT * INTO lead_row
  FROM app.leads AS l
  WHERE l.tenant_id = p_tenant_id AND l.lead_code = p_lead_code AND l.deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF p_timezone IS NOT NULL AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN
    tz := p_timezone;
  END IF;
  today := (now() AT TIME ZONE tz)::date;

  IF p_include_documents THEN
    SELECT count(*) INTO c_outreach FROM app.sales_outreach AS o
    WHERE o.tenant_id = p_tenant_id AND o.lead_id = lead_row.id;
    SELECT count(*) INTO c_quotations FROM app.quotations AS q
    WHERE q.tenant_id = p_tenant_id AND q.lead_id = lead_row.id;
    SELECT count(*) INTO c_proformas FROM app.proforma_invoices AS pi
    WHERE pi.tenant_id = p_tenant_id AND pi.lead_id = lead_row.id;
    SELECT count(*), count(*) FILTER (WHERE ti.status = 'Issued') INTO c_invoices, c_issued
    FROM app.tax_invoices AS ti
    WHERE ti.tenant_id = p_tenant_id AND ti.lead_id = lead_row.id;

    SELECT jsonb_build_object(
      'currency', CASE WHEN count(DISTINCT t.currency) = 1 THEN min(t.currency) END,
      'invoiced', coalesce(sum(t.total), 0)::text,
      'received', coalesce(sum(least(t.paid, t.total)), 0)::text,
      'outstanding', coalesce(sum(greatest(t.total - t.paid, 0)), 0)::text,
      'overdue', coalesce(
        sum(CASE WHEN t.paid < t.total AND t.due_date IS NOT NULL AND t.due_date < today THEN t.total - t.paid END),
        0
      )::text,
      'overdueCount', count(*) FILTER (WHERE t.paid < t.total AND t.due_date IS NOT NULL AND t.due_date < today)
    )
    INTO money_summary
    FROM (
      SELECT
        ti.total,
        ti.currency,
        ti.due_date,
        coalesce((
          SELECT sum(p.amount) FROM app.payments AS p
          WHERE p.tenant_id = ti.tenant_id AND p.tax_invoice_id = ti.id AND p.status = 'Received'
        ), 0) AS paid
      FROM app.tax_invoices AS ti
      WHERE ti.tenant_id = p_tenant_id AND ti.lead_id = lead_row.id AND ti.status = 'Issued'
    ) AS t;
  END IF;

  IF p_include_payments THEN
    SELECT count(*) INTO c_payments FROM app.payments AS p
    WHERE p.tenant_id = p_tenant_id
      AND (p.lead_id = lead_row.id OR EXISTS (
        SELECT 1 FROM app.tax_invoices AS ti
        WHERE ti.tenant_id = p.tenant_id AND ti.id = p.tax_invoice_id AND ti.lead_id = lead_row.id
      ));
  END IF;

  IF p_include_operations THEN
    SELECT count(*) INTO c_e_invoices FROM app.e_invoices AS e
    WHERE e.tenant_id = p_tenant_id AND e.lead_id = lead_row.id;
    SELECT count(*) INTO c_e_waybills FROM app.e_waybills AS e
    WHERE e.tenant_id = p_tenant_id AND e.lead_id = lead_row.id;
    SELECT count(*) INTO c_challans FROM app.delivery_challans AS dc
    WHERE dc.tenant_id = p_tenant_id AND dc.lead_id = lead_row.id;
    SELECT count(*) INTO c_orders FROM app.order_trackings AS ot
    WHERE ot.tenant_id = p_tenant_id AND ot.lead_id = lead_row.id;
  END IF;

  SELECT coalesce(jsonb_agg(r.payload ORDER BY r.occurred_at, r.ord, r.code), '[]'::jsonb)
  INTO events
  FROM (
    SELECT
      1 AS ord,
      lead_row.lead_code AS code,
      lead_row.created_at AS occurred_at,
      jsonb_build_object(
        'kind', 'lead',
        'code', lead_row.lead_code,
        'title', coalesce(nullif(btrim(lead_row.first_name || ' ' || lead_row.last_name), ''), lead_row.organization),
        'status', lead_row.status,
        'at', lead_row.created_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', lead_row.owner_name,
        'facts', app.journey_facts(
          'Source', lead_row.origin,
          'Organization', lead_row.organization,
          'Request', lead_row.request_for,
          'Purpose', lead_row.purpose
        ),
        'refs', '[]'::jsonb,
        'payment', NULL
      ) AS payload
    UNION ALL
    SELECT
      10,
      lead_row.lead_code,
      lead_row.journey_archived_at,
      jsonb_build_object(
        'kind', 'archive',
        'code', lead_row.lead_code,
        'title', 'Journey archived',
        'status', 'Archived',
        'at', lead_row.journey_archived_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', '',
        'facts', '[]'::jsonb,
        'refs', '[]'::jsonb,
        'payment', NULL
      )
    WHERE lead_row.journey_archived_at IS NOT NULL
    UNION ALL
    SELECT
      2,
      o.outreach_code,
      o.created_at,
      jsonb_build_object(
        'kind', 'outreach',
        'code', o.outreach_code,
        'title', coalesce(nullif(btrim(o.subject), ''), o.recipient_name),
        'status', o.status,
        'at', o.created_at,
        'amount', o.amount::text,
        'currency', CASE WHEN o.amount IS NULL THEN NULL ELSE o.currency END,
        'ownerName', o.owner_name,
        'facts', app.journey_facts(
          'Recipient', o.recipient_name,
          'Email', o.email,
          'Outreach date', o.outreach_date::text
        ),
        'refs', '[]'::jsonb,
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.sales_outreach AS so
      WHERE so.tenant_id = p_tenant_id AND so.lead_id = lead_row.id AND p_include_documents
      ORDER BY so.created_at DESC LIMIT per_kind
    ) AS o
    UNION ALL
    SELECT
      3,
      q.quotation_code,
      q.created_at,
      jsonb_build_object(
        'kind', 'quotation',
        'code', q.quotation_code,
        'title', coalesce(nullif(btrim(q.subject), ''), q.customer_name),
        'status', CASE WHEN q.status IN ('Draft', 'Sent') AND q.expiry_date < today THEN 'Expired' ELSE q.status END,
        'at', q.created_at,
        'amount', q.total::text,
        'currency', CASE WHEN q.total IS NULL THEN NULL ELSE q.currency END,
        'ownerName', q.owner_name,
        'facts', app.journey_facts(
          'Customer', q.customer_name,
          'Document type', q.document_type,
          'Quotation date', q.quotation_date::text,
          'Valid until', q.expiry_date::text
        ),
        'refs', '[]'::jsonb,
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.quotations AS qq
      WHERE qq.tenant_id = p_tenant_id AND qq.lead_id = lead_row.id AND p_include_documents
      ORDER BY qq.created_at DESC LIMIT per_kind
    ) AS q
    UNION ALL
    SELECT
      4,
      pi.proforma_code,
      pi.created_at,
      jsonb_build_object(
        'kind', 'proforma',
        'code', pi.proforma_code,
        'title', coalesce(nullif(btrim(pi.subject), ''), pi.customer_name),
        'status', pi.status,
        'at', pi.created_at,
        'amount', pi.total::text,
        'currency', CASE WHEN pi.total IS NULL THEN NULL ELSE pi.currency END,
        'ownerName', pi.owner_name,
        'facts', app.journey_facts(
          'Customer', pi.customer_name,
          'Document type', pi.document_type,
          'Proforma date', pi.proforma_date::text
        ),
        'refs', CASE
          WHEN pi.quotation_code IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(jsonb_build_object('kind', 'quotation', 'code', pi.quotation_code))
        END,
        'payment', NULL
      )
    FROM (
      SELECT pp.*, qt.quotation_code
      FROM app.proforma_invoices AS pp
      LEFT JOIN app.quotations AS qt ON qt.tenant_id = pp.tenant_id AND qt.id = pp.quotation_id
      WHERE pp.tenant_id = p_tenant_id AND pp.lead_id = lead_row.id AND p_include_documents
      ORDER BY pp.created_at DESC LIMIT per_kind
    ) AS pi
    UNION ALL
    SELECT
      5,
      t.invoice_code,
      t.created_at,
      jsonb_build_object(
        'kind', 'tax_invoice',
        'code', t.invoice_code,
        'title', t.customer_name,
        'status', t.status,
        'at', t.created_at,
        'amount', t.total::text,
        'currency', t.currency,
        'ownerName', t.owner_name,
        'facts', app.journey_facts(
          'Invoice date', t.invoice_date::text,
          'Due date', t.due_date::text,
          'Subtotal', t.subtotal::text,
          'Tax', t.tax_amount::text
        ),
        'refs', '[]'::jsonb,
        'payment', CASE WHEN t.status = 'Issued' THEN app.invoice_payment_json(t.total, t.paid, t.due_date, today) END
      )
    FROM (
      SELECT
        ti.*,
        coalesce((
          SELECT sum(p.amount) FROM app.payments AS p
          WHERE p.tenant_id = ti.tenant_id AND p.tax_invoice_id = ti.id AND p.status = 'Received'
        ), 0) AS paid
      FROM app.tax_invoices AS ti
      WHERE ti.tenant_id = p_tenant_id AND ti.lead_id = lead_row.id AND p_include_documents
      ORDER BY ti.created_at DESC LIMIT per_kind
    ) AS t
    UNION ALL
    SELECT
      6,
      'PAY-' || lpad(py.payment_number::text, 6, '0'),
      py.created_at,
      jsonb_build_object(
        'kind', 'payment',
        'code', 'PAY-' || lpad(py.payment_number::text, 6, '0'),
        'title', py.name,
        'status', py.status,
        'at', py.created_at,
        'amount', py.amount::text,
        'currency', py.invoice_currency,
        'ownerName', py.owner_name,
        'facts', app.journey_facts('Detail', py.detail),
        'refs', CASE
          WHEN py.invoice_code IS NULL THEN '[]'::jsonb
          ELSE jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', py.invoice_code))
        END,
        'payment', NULL
      )
    FROM (
      SELECT pm.*, ti.invoice_code, ti.currency AS invoice_currency
      FROM app.payments AS pm
      LEFT JOIN app.tax_invoices AS ti ON ti.tenant_id = pm.tenant_id AND ti.id = pm.tax_invoice_id
      WHERE pm.tenant_id = p_tenant_id
        AND p_include_payments
        AND (pm.lead_id = lead_row.id OR ti.lead_id = lead_row.id)
      ORDER BY pm.created_at DESC LIMIT per_kind
    ) AS py
    UNION ALL
    SELECT
      7,
      e.e_invoice_code,
      e.created_at,
      jsonb_build_object(
        'kind', 'e_invoice',
        'code', e.e_invoice_code,
        'title', e.customer_name,
        'status', e.status,
        'at', e.created_at,
        'amount', e.total::text,
        'currency', e.currency,
        'ownerName', e.owner_name,
        'facts', app.journey_facts(
          'IRN', e.irn,
          'Acknowledgement', e.ack_number,
          'Acknowledgement date', e.ack_date::text,
          'Cancelled', CASE WHEN e.status = 'Cancelled' THEN e.cancel_reason END
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', e.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.e_invoices AS ei
      WHERE ei.tenant_id = p_tenant_id AND ei.lead_id = lead_row.id AND p_include_operations
      ORDER BY ei.created_at DESC LIMIT per_kind
    ) AS e
    UNION ALL
    SELECT
      8,
      w.e_waybill_code,
      w.created_at,
      jsonb_build_object(
        'kind', 'e_waybill',
        'code', w.e_waybill_code,
        'title', w.customer_name,
        'status', CASE
          WHEN w.status = 'Cancelled' THEN 'Cancelled'
          WHEN w.valid_until IS NOT NULL AND w.valid_until < today THEN 'Expired'
          ELSE 'Active'
        END,
        'at', w.created_at,
        'amount', w.total::text,
        'currency', w.currency,
        'ownerName', w.owner_name,
        'facts', app.journey_facts(
          'E-way bill no.', w.ewb_number,
          'E-way bill date', w.ewb_date::text,
          'Valid until', w.valid_until::text,
          'Transport', w.transport_mode,
          'Vehicle', w.vehicle_number,
          'Transporter', w.transporter_name,
          'Route', nullif(btrim(coalesce(w.from_place, '') || ' to ' || coalesce(w.to_place, '')), 'to'),
          'Cancelled', CASE WHEN w.status = 'Cancelled' THEN w.cancel_reason END
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', w.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT * FROM app.e_waybills AS ew
      WHERE ew.tenant_id = p_tenant_id AND ew.lead_id = lead_row.id AND p_include_operations
      ORDER BY ew.created_at DESC LIMIT per_kind
    ) AS w
    UNION ALL
    SELECT
      9,
      c.challan_code,
      c.created_at,
      jsonb_build_object(
        'kind', 'challan',
        'code', c.challan_code,
        'title', c.customer_name,
        'status', c.status,
        'at', c.created_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', c.owner_name,
        'facts', app.journey_facts(
          'Challan date', c.challan_date::text,
          'Goods', c.goods,
          'Dispatched through', c.dispatched_through,
          'Destination', c.destination,
          'Tracking number', c.tracking_number,
          'Cancelled', CASE WHEN c.status = 'Cancelled' THEN c.cancel_reason END
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', c.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT
        dc.*,
        (
          SELECT string_agg(left(btrim(coalesce(item ->> 'name', '')), 80) || ' x ' || coalesce(item ->> 'quantity', ''), ', ')
          FROM jsonb_array_elements(dc.items) AS item
        ) AS goods
      FROM app.delivery_challans AS dc
      WHERE dc.tenant_id = p_tenant_id AND dc.lead_id = lead_row.id AND p_include_operations
      ORDER BY dc.created_at DESC LIMIT per_kind
    ) AS c
    UNION ALL
    SELECT
      9,
      od.order_code,
      od.created_at,
      jsonb_build_object(
        'kind', 'order',
        'code', od.order_code,
        'title', od.customer_name,
        'status', od.status,
        'at', od.created_at,
        'amount', NULL,
        'currency', NULL,
        'ownerName', od.owner_name,
        'facts', app.journey_facts(
          'Order date', od.order_date::text,
          'Assigned to', od.assigned_to,
          'Progress', od.progress::text || '%',
          'Current stage', od.current_name,
          'Delivery provider', od.courier_name,
          'Tracking number', od.tracking_number,
          'Completed', (od.completed_at AT TIME ZONE tz)::date::text
        ),
        'refs', jsonb_build_array(jsonb_build_object('kind', 'tax_invoice', 'code', od.invoice_code)),
        'payment', NULL
      )
    FROM (
      SELECT ot.*, m.progress, m.current_name
      FROM app.order_trackings AS ot
      CROSS JOIN LATERAL app.order_tracking_metrics(ot.tenant_id, ot.id) AS m
      WHERE ot.tenant_id = p_tenant_id AND ot.lead_id = lead_row.id AND p_include_operations
      ORDER BY ot.created_at DESC LIMIT per_kind
    ) AS od
  ) AS r;

  RETURN jsonb_build_object(
    'lead', app.lead_json(to_jsonb(lead_row)),
    'today', today,
    'generatedAt', now(),
    'access', jsonb_build_object(
      'documents', coalesce(p_include_documents, false),
      'operations', coalesce(p_include_operations, false),
      'payments', coalesce(p_include_payments, false)
    ),
    'counts', jsonb_build_object(
      'outreach', c_outreach,
      'quotations', c_quotations,
      'proformas', c_proformas,
      'taxInvoices', c_invoices,
      'issuedTaxInvoices', c_issued,
      'payments', c_payments,
      'eInvoices', c_e_invoices,
      'eWaybills', c_e_waybills,
      'challans', c_challans,
      'orders', c_orders
    ),
    'money', money_summary,
    'truncated', greatest(c_outreach, c_quotations, c_proformas, c_invoices, c_payments, c_e_invoices, c_e_waybills, c_challans, c_orders) > per_kind,
    'events', events
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_lead_journey(uuid, text, text, boolean, boolean, boolean) FROM PUBLIC;

DO $$
DECLARE
  signature constant text := 'public.tenant_lead_journey(uuid, text, text, boolean, boolean, boolean)';
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION ' || signature || ' FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION ' || signature || ' TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';