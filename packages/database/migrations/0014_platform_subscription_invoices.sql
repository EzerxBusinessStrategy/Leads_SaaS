-- Platform subscription invoices and the Super Admin invoice template.
-- One current-period invoice is stored per company. Issued snapshots stay on the invoice row.
-- Rollback: drop the invoice functions, then platform.subscription_invoices and
-- platform.invoice_templates.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE TABLE IF NOT EXISTS platform.invoice_templates (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name text NOT NULL,
  logo_data_url text,
  header_text text NOT NULL DEFAULT '',
  footer_text text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  tax_id text NOT NULL DEFAULT '',
  payment_terms text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  accent_color text NOT NULL DEFAULT '#1d4ed8',
  invoice_prefix text NOT NULL DEFAULT 'INV-',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoice_templates_accent_check CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT invoice_templates_prefix_check CHECK (invoice_prefix ~ '^[A-Z]{2,8}-$')
);

INSERT INTO platform.invoice_templates (
  id, business_name, header_text, footer_text, payment_terms
) VALUES (
  1,
  'CRMS',
  'Platform subscription invoice',
  'This invoice covers the CRMS platform subscription for the named company.',
  'Due on the renewal date.'
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform.subscription_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  tenant_code text,
  subscription_code text NOT NULL,
  company_name text NOT NULL,
  owner_name text NOT NULL,
  owner_email text NOT NULL,
  admin_email text NOT NULL,
  plan_name text NOT NULL,
  billing_interval text NOT NULL,
  amount_minor integer NOT NULL,
  paid_minor integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  period_start timestamptz NOT NULL,
  period_end timestamptz,
  due_at timestamptz,
  status text NOT NULL,
  template_snapshot jsonb NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  last_sent_at timestamptz,
  last_sent_to text,
  CONSTRAINT subscription_invoices_number_unique UNIQUE (invoice_number),
  CONSTRAINT subscription_invoices_tenant_unique UNIQUE (tenant_id),
  CONSTRAINT subscription_invoices_amount_check CHECK (amount_minor >= 0 AND paid_minor >= 0),
  CONSTRAINT subscription_invoices_status_check CHECK (status IN ('Open', 'Paid', 'Overdue'))
);

ALTER TABLE platform.invoice_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.invoice_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_invoices FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.platform_get_invoice_template()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT jsonb_build_object(
    'businessName', business_name,
    'logoDataUrl', logo_data_url,
    'headerText', header_text,
    'footerText', footer_text,
    'address', address,
    'taxId', tax_id,
    'paymentTerms', payment_terms,
    'notes', notes,
    'accentColor', accent_color,
    'invoicePrefix', invoice_prefix
  )
  FROM platform.invoice_templates
  WHERE id = 1;
$$;

CREATE OR REPLACE FUNCTION public.platform_save_invoice_template(template jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
BEGIN
  UPDATE platform.invoice_templates
  SET
    business_name = template ->> 'businessName',
    logo_data_url = nullif(template ->> 'logoDataUrl', ''),
    header_text = coalesce(template ->> 'headerText', ''),
    footer_text = coalesce(template ->> 'footerText', ''),
    address = coalesce(template ->> 'address', ''),
    tax_id = coalesce(template ->> 'taxId', ''),
    payment_terms = coalesce(template ->> 'paymentTerms', ''),
    notes = coalesce(template ->> 'notes', ''),
    accent_color = template ->> 'accentColor',
    invoice_prefix = template ->> 'invoicePrefix',
    updated_at = now()
  WHERE id = 1;
  RETURN public.platform_get_invoice_template();
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_upsert_subscription_invoice(invoice jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  payload jsonb;
BEGIN
  INSERT INTO platform.subscription_invoices (
    invoice_number, tenant_id, tenant_code, subscription_code, company_name, owner_name,
    owner_email, admin_email, plan_name, billing_interval, amount_minor, paid_minor, currency,
    period_start, period_end, due_at, status, template_snapshot, issued_at
  ) VALUES (
    invoice ->> 'number',
    (invoice ->> 'companyId')::uuid,
    invoice ->> 'tenantCode',
    invoice ->> 'subscriptionCode',
    invoice ->> 'company',
    invoice ->> 'ownerName',
    invoice ->> 'ownerEmail',
    invoice ->> 'adminEmail',
    invoice ->> 'planName',
    invoice ->> 'billingInterval',
    (invoice ->> 'amountMinor')::integer,
    coalesce((invoice ->> 'paidMinor')::integer, 0),
    'INR',
    (invoice ->> 'periodStart')::timestamptz,
    nullif(invoice ->> 'periodEnd', '')::timestamptz,
    nullif(invoice ->> 'dueAt', '')::timestamptz,
    invoice ->> 'status',
    coalesce(invoice -> 'template', '{}'::jsonb),
    coalesce((invoice ->> 'issuedAt')::timestamptz, now())
  )
  ON CONFLICT (tenant_id) DO UPDATE
  SET
    status = EXCLUDED.status,
    due_at = platform.subscription_invoices.due_at
  RETURNING jsonb_build_object(
    'id', id,
    'number', invoice_number,
    'companyId', tenant_id,
    'tenantCode', tenant_code,
    'subscriptionCode', subscription_code,
    'company', company_name,
    'ownerName', owner_name,
    'ownerEmail', owner_email,
    'adminEmail', admin_email,
    'planName', plan_name,
    'billingInterval', billing_interval,
    'amountMinor', amount_minor,
    'paidMinor', paid_minor,
    'currency', currency,
    'periodStart', period_start,
    'periodEnd', period_end,
    'dueAt', due_at,
    'status', status,
    'issuedAt', issued_at,
    'lastSentAt', last_sent_at,
    'lastSentTo', last_sent_to
  )
  INTO payload;
  RETURN payload;
END;
$$;

CREATE OR REPLACE FUNCTION public.platform_mark_invoice_sent(invoice_key text, sent_to text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  payload jsonb;
BEGIN
  UPDATE platform.subscription_invoices
  SET last_sent_at = now(), last_sent_to = sent_to
  WHERE invoice_number = invoice_key OR id::text = invoice_key
  RETURNING jsonb_build_object('number', invoice_number, 'lastSentAt', last_sent_at, 'lastSentTo', last_sent_to)
  INTO payload;
  RETURN payload;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_get_invoice_template() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_save_invoice_template(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_upsert_subscription_invoice(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_mark_invoice_sent(text, text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_invoice_template() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_save_invoice_template(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_upsert_subscription_invoice(jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_mark_invoice_sent(text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_get_invoice_template() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_save_invoice_template(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_upsert_subscription_invoice(jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_mark_invoice_sent(text, text) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_get_invoice_template() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_save_invoice_template(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_upsert_subscription_invoice(jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_mark_invoice_sent(text, text) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
