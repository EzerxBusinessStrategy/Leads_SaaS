import { describe, expect, it } from "vitest";
import {
  httpStatusFromUnknown,
  shouldRecordTenantApiLog,
  tenantApiRequestPath,
} from "./tenant-api-log.js";

describe("tenant API request logging", () => {
  it("keeps tenant API paths and drops query strings", () => {
    expect(tenantApiRequestPath("/api/v1/tenant/leads?q=secret")).toBe("/api/v1/tenant/leads");
    expect(tenantApiRequestPath("/health")).toBeNull();
  });

  it("skips log-list reads so polling does not fill the table", () => {
    expect(shouldRecordTenantApiLog("GET", "/api/v1/tenant/admin/api-logs")).toBe(false);
    expect(shouldRecordTenantApiLog("GET", "/api/v1/tenant/admin/logs")).toBe(false);
    expect(shouldRecordTenantApiLog("GET", "/api/v1/tenant/leads")).toBe(true);
    expect(shouldRecordTenantApiLog("POST", "/api/v1/tenant/leads")).toBe(true);
  });

  it("reads Nest status codes and treats unknown failures as 500", () => {
    expect(httpStatusFromUnknown({ getStatus: () => 403 })).toBe(403);
    expect(httpStatusFromUnknown(new Error("boom"))).toBe(500);
  });
});
