import type { PlatformTenantRecord } from "./dashboard-report.js";

export type PlatformSubscriptionRecord = {
  id: string;
  subscriptionCode: string;
  companyId: string;
  tenantCode: string | null;
  company: string;
  slug: string;
  planName: string;
  billingInterval: PlatformTenantRecord["billingInterval"];
  monthlyAmountMinor: number;
  status: PlatformTenantRecord["status"];
  createdAt: string;
  renewalAt: string | null;
};

export function buildPlatformSubscriptions(
  tenants: PlatformTenantRecord[],
): PlatformSubscriptionRecord[] {
  return tenants.map((tenant) => {
    const subscriptionCode = tenant.subscriptionCode ?? tenant.id;
    return {
      id: subscriptionCode,
      subscriptionCode,
      companyId: tenant.id,
      tenantCode: tenant.tenantCode,
      company: tenant.name,
      slug: tenant.slug,
      planName: tenant.planName,
      billingInterval: tenant.billingInterval,
      monthlyAmountMinor: tenant.monthlyAmountMinor,
      status: tenant.status,
      createdAt: tenant.createdAt,
      renewalAt: tenant.renewalAt,
    };
  });
}
