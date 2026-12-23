import { describe, expect, it } from "vitest";
import type { PlatformTenantRecord } from "./dashboard-report.js";
import {
  fallbackTenantAudit,
  fallbackTenantSupport,
  parseTenantAuditPage,
  parseTenantSupport,
  readAuditPageQuery,
} from "./tenant-history.js";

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

describe("tenant support and audit history", () => {
  it("returns an empty ticket list when no support records exist for the tenant", () => {
    expect(fallbackTenantSupport(tenant)).toEqual({
      tenantId: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      tickets: [],
    });
    expect(
      parseTenantSupport({
        tenantId: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        tickets: [],
      })?.tickets,
    ).toEqual([]);
    expect(
      parseTenantSupport({
        tenantId: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        tickets: [
          {
            id: "TKT-000001",
            subject: "Workspace invitation pending",
            status: "open",
            priority: "normal",
            requesterName: tenant.adminName,
            requesterEmail: tenant.adminEmail,
            createdAt: tenant.createdAt,
            updatedAt: tenant.createdAt,
            description: "The invited administrator has not received the workspace email.",
            category: "Onboarding",
          },
        ],
      })?.tickets[0]?.id,
    ).toBe("TKT-000001");
  });

  it("rejects support payloads that are not tenant records", () => {
    expect(parseTenantSupport({ tickets: [] })).toBeNull();
  });

  it("paginates recorded tenant lifecycle events when the audit store is not yet applied", () => {
    const first = fallbackTenantAudit(tenant, 1, 1);
    expect(first.total).toBe(2);
    expect(first.totalPages).toBe(2);
    expect(first.events).toHaveLength(1);
    expect(first.events[0]?.action).toBe("Tenant registered");
    expect(fallbackTenantAudit(tenant, 2, 1).events[0]?.action).toBe("Tenant administrator created");
  });

  it("accepts a tenant audit page and rejects a malformed page query", () => {
    expect(readAuditPageQuery({})).toEqual({ page: 1, pageSize: 10 });
    expect(readAuditPageQuery({ page: "0", pageSize: "10" })).toBe("Enter a valid audit page.");
    expect(readAuditPageQuery({ page: "1", pageSize: "51" })).toBe("Enter a valid audit page.");
    expect(
      parseTenantAuditPage({
        tenantId: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        page: 1,
        pageSize: 10,
        total: 1,
        totalPages: 1,
        events: [
          {
            id: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f52",
            occurredAt: tenant.createdAt,
            actor: "System",
            action: "Tenant registered",
            target: tenant.slug,
            detail: "QA Clinic 1524 was registered on the Starter plan.",
          },
        ],
      })?.events,
    ).toHaveLength(1);
  });
});
