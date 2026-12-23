-- Platform subscription payment records for Super Admin Payments & Refunds.
-- One current settlement row is stored per platform invoice. This is not tenant customer billing.
-- Payment and refund execution stay outside this migration.
-- Rollback: drop the payment functions, then platform.subscription_payments.
-- Deployment: not applied. Remote execution requires explicit authorization.

CREATE TABLE IF NOT EXISTS platform.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_code text NOT NULL,
  tenant_id uuid NOT NULL REFERENCES platform.tenants (id),
  tenant_code text,
  subscription_code text NOT NULL,
  company_name text NOT NULL,
  invoice_number text NOT NULL,
  provider text NOT NULL DEFAULT 'Platform billing',
  provider_reference text NOT NULL,
  amount_minor integer NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL,
  occurred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_payments_code_unique UNIQUE (payment_code),
  CONSTRAINT subscription_payments_invoice_unique UNIQUE (invoice_number),
  CONSTRAINT subscription_payments_amount_check CHECK (amount_minor >= 0),
  CONSTRAINT subscription_payments_status_check CHECK (status IN ('Succeeded', 'Pending', 'Failed', 'Refunded'))
);

CREATE INDEX IF NOT EXISTS subscription_payments_tenant_id_idx
  ON platform.subscription_payments (tenant_id);

ALTER TABLE platform.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_payments FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.platform_list_subscription_payments()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', payment_code,
    'transaction', payment_code,
    'companyId', tenant_id,
    'tenantCode', coalesce(tenant_code, ''),
    'subscriptionCode', subscription_code,
    'company', company_name,
    'invoice', invoice_number,
    'provider', provider,
    'amountMinor', amount_minor,
    'currency', currency,
    'status', status,
    'occurredAt', occurred_at,
    'providerRef', provider_reference
  ) ORDER BY payment_code), '[]'::jsonb)
  FROM platform.subscription_payments;
$$;

CREATE OR REPLACE FUNCTION public.platform_upsert_subscription_payment(payment jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = platform, pg_temp
AS $$
DECLARE
  payload jsonb;
BEGIN
  INSERT INTO platform.subscription_payments (
    payment_code, tenant_id, tenant_code, subscription_code, company_name, invoice_number,
    provider, provider_reference, amount_minor, currency, status, occurred_at
  ) VALUES (
    payment ->> 'transaction',
    (payment ->> 'companyId')::uuid,
    nullif(payment ->> 'tenantCode', ''),
    payment ->> 'subscriptionCode',
    payment ->> 'company',
    payment ->> 'invoice',
    coalesce(nullif(payment ->> 'provider', ''), 'Platform billing'),
    coalesce(nullif(payment ->> 'providerRef', ''), payment ->> 'invoice'),
    (payment ->> 'amountMinor')::integer,
    'INR',
    payment ->> 'status',
    nullif(payment ->> 'occurredAt', '')::timestamptz
  )
  ON CONFLICT (invoice_number) DO UPDATE
  SET
    payment_code = EXCLUDED.payment_code,
    tenant_code = EXCLUDED.tenant_code,
    subscription_code = EXCLUDED.subscription_code,
    company_name = EXCLUDED.company_name,
    amount_minor = EXCLUDED.amount_minor,
    status = CASE
      WHEN platform.subscription_payments.status IN ('Failed', 'Refunded')
        AND EXCLUDED.status = 'Pending'
      THEN platform.subscription_payments.status
      ELSE EXCLUDED.status
    END,
    occurred_at = coalesce(platform.subscription_payments.occurred_at, EXCLUDED.occurred_at),
    updated_at = now()
  RETURNING jsonb_build_object(
    'id', payment_code,
    'transaction', payment_code,
    'companyId', tenant_id,
    'tenantCode', coalesce(tenant_code, ''),
    'subscriptionCode', subscription_code,
    'company', company_name,
    'invoice', invoice_number,
    'provider', provider,
    'amountMinor', amount_minor,
    'currency', currency,
    'status', status,
    'occurredAt', occurred_at,
    'providerRef', provider_reference
  )
  INTO payload;
  RETURN payload;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_subscription_payments() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.platform_upsert_subscription_payment(jsonb) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_subscription_payments() FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_upsert_subscription_payment(jsonb) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_list_subscription_payments() FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION public.platform_upsert_subscription_payment(jsonb) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_list_subscription_payments() TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.platform_upsert_subscription_payment(jsonb) TO service_role';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
