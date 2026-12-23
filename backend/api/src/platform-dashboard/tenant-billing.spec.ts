import { describe, expect, it } from "vitest";
import { buildTenantBilling } from "./tenant-billing.js";
import type { PlatformTenantRecord } from "./dashboard-report.js";

const tenant: PlatformTenantRecord = {
  id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  tenantCode: "0000271",
  subscriptionCode: "SUB-000001",
  name: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  status: "active",
  planName: "Starter",
  billingInterval: "monthly",
  ownerName: "QA Admin Retest",
  ownerEmail: "qa.clinic.1524@example.test",
  monthlyAmountMinor: 149900,
  renewalAt: "2027-01-14T00:00:00.000Z",
  createdAt: "2026-12-14T09:55:31.750Z",
  industry: null,
  adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
  adminName: "QA Admin Retest",
  adminEmail: "qa.clinic.1524@example.test",
};

describe("tenant billing history", () => {
  it("returns the stored subscription billing details and recorded history events", () => {
    expect(buildTenantBilling(tenant)).toEqual({
      tenantId: tenant.id,
      tenantCode: "0000271",
      subscriptionCode: "SUB-000001",
      name: tenant.name,
      slug: tenant.slug,
      planName: "Starter",
      billingInterval: "monthly",
      monthlyAmountMinor: 149900,
      currency: "INR",
      status: "active",
      ownerName: tenant.ownerName,
      ownerEmail: tenant.ownerEmail,
      adminName: tenant.adminName,
      adminEmail: tenant.adminEmail,
      createdAt: tenant.createdAt,
      renewalAt: tenant.renewalAt,
      cancelAt: null,
      invoices: [],
      payments: [],
      history: [
        {
          id: `${tenant.id}-opened`,
          type: "Subscription opened",
          planName: "Starter",
          billingInterval: "monthly",
          amountMinor: 149900,
          status: "active",
          at: tenant.createdAt,
        },
        {
          id: `${tenant.id}-renewal`,
          type: "Renewal scheduled",
          planName: "Starter",
          billingInterval: "monthly",
          amountMinor: 149900,
          status: "active",
          at: tenant.renewalAt,
        },
      ],
    });
  });

  it("omits a renewal event when no renewal date is stored", () => {
    expect(buildTenantBilling({ ...tenant, renewalAt: null }).history).toHaveLength(1);
  });
});
