import { readSubscriptionCode } from "./subscription-code";

const tenantIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tenantCodePattern = /^[0-9]{4,}27[1-9]$/;

export function isTenantId(value: string) {
  return tenantIdPattern.test(value);
}

export function isTenantCode(value: string) {
  return tenantCodePattern.test(value.trim());
}

export function isCompanyRouteId(value: string) {
  return isTenantId(value) || isTenantCode(value) || Boolean(readSubscriptionCode(value));
}

export function companyRouteId(value: string) {
  if (isTenantId(value)) return value;
  const code = value.trim();
  if (tenantCodePattern.test(code)) return code;
  return readSubscriptionCode(code);
}
