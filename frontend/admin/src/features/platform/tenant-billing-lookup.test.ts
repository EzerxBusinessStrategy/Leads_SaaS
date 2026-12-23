import { describe, expect, it } from "vitest";
import { filterTenantLookupOptions, tenantLookupMatches } from "./tenant-lookup";

const tenants = [
  {
    id: "fe597987-9620-45c3-ab96-4838d07c5635",
    name: "QA Clinic 1405",
    slug: "qa-clinic-1405",
    tenantCode: "0000271",
    subscriptionCode: "SUB-000001",
    plan: "Starter",
  },
  {
    id: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
    name: "QA Clinic 1524",
    slug: "qa-clinic-1524",
    tenantCode: "0000272",
    subscriptionCode: "SUB-000002",
    plan: "Starter",
  },
];

describe("tenant billing lookup", () => {
  it("finds a tenant by company, tenant ID, subscription ID, or workspace", () => {
    expect(tenantLookupMatches(tenants[0]!, "QA Clinic 1405")).toBe(true);
    expect(tenantLookupMatches(tenants[0]!, "0000271")).toBe(true);
    expect(tenantLookupMatches(tenants[0]!, "SUB-000001")).toBe(true);
    expect(tenantLookupMatches(tenants[0]!, "qa-clinic-1405")).toBe(true);
    expect(tenantLookupMatches(tenants[0]!, "0000272")).toBe(false);
  });

  it("returns only the matching tenant for a tenant ID search", () => {
    expect(filterTenantLookupOptions(tenants, "0000272")).toEqual([tenants[1]]);
  });
});
