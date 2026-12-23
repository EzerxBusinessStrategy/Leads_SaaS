import { describe, expect, it } from "vitest";
import { withSubscriptionCodes } from "./subscription-code.js";
import { buildPlatformSubscriptions } from "./platform-subscriptions.js";
import type { PlatformTenantRecord } from "./dashboard-report.js";

const tenant: PlatformTenantRecord = {
  id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000271",
  subscriptionCode: "SUB-000002",
  name: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  status: "active",
  planName: "Starter",
  billingInterval: "monthly",
  ownerName: "Clinic Owner",
  ownerEmail: "owner@clinic.test",
  monthlyAmountMinor: 149900,
  renewalAt: "2027-01-14T09:55:31.750Z",
  createdAt: "2026-12-14T09:55:31.750Z",
  industry: null,
  adminId: "11111111-1111-4111-8111-111111111111",
  adminName: "Clinic Admin",
  adminEmail: "admin@clinic.test",
};

describe("platform subscriptions", () => {
  it("maps each stored tenant to one live subscription record", () => {
    expect(buildPlatformSubscriptions([tenant])).toEqual([
      {
        id: "SUB-000002",
        subscriptionCode: "SUB-000002",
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
      },
    ]);
  });

  it("keeps a company and its subscription on the same tenant identifiers", () => {
    const [linked] = buildPlatformSubscriptions(withSubscriptionCodes([{ ...tenant, subscriptionCode: null }]));
    expect(linked).toMatchObject({
      id: "SUB-000001",
      subscriptionCode: "SUB-000001",
      companyId: tenant.id,
      tenantCode: "0000271",
    });
  });
});
