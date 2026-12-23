import { describe, expect, it } from "vitest";
import {
  formatIstDateTime,
  formatSupportStatus,
  parsePlatformAuditPage,
  parsePlatformSupport,
} from "./tenant-history";

const support = {
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  name: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  tickets: [],
};

const audit = {
  tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
  name: "QA Clinic 1524",
  slug: "qa-clinic-1524",
  page: 1,
  pageSize: 10,
  total: 1,
  totalPages: 1,
  events: [
    {
      id: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f52",
      occurredAt: "2026-12-14T09:55:31.750Z",
      actor: "System",
      action: "Tenant registered",
      target: "qa-clinic-1524",
      detail: "QA Clinic 1524 was registered on the Starter plan.",
    },
  ],
};

describe("company support and audit history", () => {
  it("accepts a tenant support payload and rejects sample tickets without tenant identity", () => {
    expect(parsePlatformSupport(support)?.tickets).toEqual([]);
    expect(parsePlatformSupport({ tickets: [{ id: "TKT-2042" }] })).toBeNull();
  });

  it("accepts a paginated tenant audit page and formats IST timestamps", () => {
    expect(parsePlatformAuditPage(audit)?.events).toHaveLength(1);
    expect(parsePlatformAuditPage({ ...audit, events: [{ action: "Plan detail viewed" }] })).toBeNull();
    expect(formatSupportStatus("open")).toBe("Open");
    expect(formatIstDateTime("2026-12-14T09:55:31.750Z")).toContain("2026");
  });
});
