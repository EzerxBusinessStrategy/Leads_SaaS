import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatIstMonth,
  formatUsagePair,
  parsePlatformUsage,
  parsePlatformUsageList,
  usageDirectoryRow,
  usagePercent,
} from "./usage-directory";

const record = {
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

describe("usage directory", () => {
  it("maps live usage into directory rows with IST period labels", () => {
    const parsed = {
      ...record,
      tenantCode: record.tenantId,
      subscriptionCode: record.tenantId,
      updatedAt: record.storageMeasuredAt,
      events: [],
    };
    expect(parsePlatformUsageList({ usage: [record, { tenantId: "bad" }] })).toEqual([parsed]);
    expect(parsePlatformUsage(record)).toEqual(parsed);
    expect(usageDirectoryRow(parsed)).toMatchObject({
      id: record.tenantId,
      companyId: record.tenantId,
      company: "QA Clinic 1524",
      tenant: record.tenantId,
      plan: "Starter",
      storage: "2 KB / 5 GB",
      email: "0 / 2,000",
      api: "4 / Custom",
      period: "Dec 2026",
      alert: "Within limit",
      storageUsed: "0",
      emailUsed: "0",
      apiUsed: "4",
    });
    expect(usageDirectoryRow(parsed).measured).toContain("2026");
    expect(usageDirectoryRow({ ...parsed, tenantCode: "0000272", subscriptionCode: "SUB-000002" })).toMatchObject({
      tenant: "0000272",
      subscription: "SUB-000002",
    });
  });

  it("formats custom limits and usage percentages from stored values", () => {
    expect(formatBytes(5368709120)).toBe("5 GB");
    expect(formatUsagePair(12, null, "count")).toBe("12 / Custom");
    expect(usagePercent(1000, 2000)).toBe(50);
    expect(usagePercent(4, null)).toBe(0);
    expect(formatIstMonth("2026-12-01")).toBe("Dec 2026");
  });
});
