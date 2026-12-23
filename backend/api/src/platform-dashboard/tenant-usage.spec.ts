import { describe, expect, it } from "vitest";
import {
  attachTenantUsageIdentity,
  fallbackUsageEvents,
  parseTenantUsage,
  parseTenantUsageList,
  usageAlert,
} from "./tenant-usage.js";

const usage = {
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  slug: "qa-clinic-1524",
  name: "QA Clinic 1524",
  planName: "Starter",
  periodStart: "2026-12-01",
  storageBytes: 2048,
  storageLimitBytes: 5368709120,
  emailsSent: 0,
  emailLimit: 2000,
  apiRequests: 4,
  apiLimit: null,
  storageMeasuredAt: "2026-12-14T12:10:00.000Z",
  alert: "Within limit",
};

const parsedUsage = {
  ...usage,
  tenantCode: usage.tenantId,
  subscriptionCode: usage.tenantId,
  updatedAt: usage.storageMeasuredAt,
  events: [],
};

describe("tenant usage", () => {
  it("parses a metered company usage record and list", () => {
    expect(parseTenantUsage(usage)).toEqual(parsedUsage);
    expect(parseTenantUsageList([usage, { tenantId: "invalid" }])).toEqual([parsedUsage]);
  });

  it("attaches operator tenant and subscription identifiers and IST tracking events", () => {
    const attached = attachTenantUsageIdentity(parsedUsage, {
      tenantCode: "0000272",
      subscriptionCode: "SUB-000002",
    });
    expect(attached.tenantCode).toBe("0000272");
    expect(attached.subscriptionCode).toBe("SUB-000002");
    expect(attached.events).toEqual(fallbackUsageEvents(attached));
    expect(attached.events.map((event) => event.meter)).toEqual(["storage", "email", "api"]);
  });

  it("rejects incomplete usage payloads", () => {
    expect(parseTenantUsage({ ...usage, storageBytes: -1 })).toBeNull();
    expect(parseTenantUsage({ ...usage, alert: "Sample exceeded" })).toBeNull();
  });

  it("marks exceeded storage or email from stored plan limits", () => {
    expect(usageAlert(usage)).toBe("Within limit");
    expect(usageAlert({ ...usage, emailsSent: 2001 })).toBe("Exceeded email");
    expect(usageAlert({ ...usage, storageBytes: 5368709121 })).toBe("Exceeded storage");
    expect(usageAlert({ ...usage, emailsSent: 2001, storageBytes: 5368709121 })).toBe(
      "Exceeded storage and email",
    );
  });
});
