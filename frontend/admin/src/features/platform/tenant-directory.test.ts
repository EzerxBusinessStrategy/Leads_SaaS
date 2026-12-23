import { describe, expect, it } from "vitest";
import { filterRows, filterSchemas } from "./filtering";
import { formatInr, parsePlatformTenantList, tenantDirectoryRow } from "./tenant-directory";

const payload = {
  tenants: [
    {
      id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
      tenantCode: "0000271",
      name: "QA Clinic 1524",
      slug: "qa-clinic-1524",
      status: "active",
      planName: "Starter",
      billingInterval: "monthly",
      ownerName: "QA Admin Retest",
      ownerEmail: "qa.clinic.1524@example.test",
      monthlyAmountMinor: 0,
      renewalAt: null,
      createdAt: "2026-12-14T09:55:31.750Z",
      adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
      adminName: "QA Admin Retest",
      adminEmail: "qa.clinic.1524@example.test",
    },
    {
      id: "8b1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f52",
      tenantCode: "0000272",
      name: "North Clinic",
      slug: "north-clinic",
      status: "trial",
      planName: "Business",
      billingInterval: "monthly",
      ownerName: "Ada North",
      ownerEmail: "ada@north.example",
      monthlyAmountMinor: 0,
      renewalAt: "2026-12-20T00:00:00.000Z",
      createdAt: "2026-12-01T09:00:00.000Z",
      adminId: "9c1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f53",
      adminName: "Ada North",
      adminEmail: "ada@north.example",
    },
    { id: "invalid" },
  ],
};

describe("tenant directory mapping", () => {
  it("keeps valid live tenant records and maps them onto company rows", () => {
    const records = parsePlatformTenantList(payload);
    expect(records).toHaveLength(2);
    expect(
      parsePlatformTenantList({
        tenants: [payload.tenants[0], { ...payload.tenants[0]!, name: "Duplicate Clinic" }],
      }),
    ).toHaveLength(1);
    expect(
      parsePlatformTenantList({
        tenants: [
          payload.tenants[0],
          { ...payload.tenants[1]!, tenantCode: "0000271" },
        ],
      }),
    ).toHaveLength(1);
    expect(tenantDirectoryRow(records[0]!)).toMatchObject({
      id: "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50",
      company: "QA Clinic 1524",
      tenant: "0000271",
      subscription: "SUB-000002",
      slug: "qa-clinic-1524",
      owner: "QA Admin Retest",
      plan: "Starter",
      interval: "Monthly",
      amount: formatInr(0),
      status: "Active",
      registered: "14 Dec 2026",
      renewal: "—",
      industry: "",
    });
    expect(
      tenantDirectoryRow({
        ...records[0]!,
        monthlyAmountMinor: 149900,
        billingInterval: "annual",
      }),
    ).toMatchObject({ amount: formatInr(149900), interval: "Annual" });
    expect(formatInr(0)).toBe("₹0.00");
    expect(formatInr(149950)).toBe("₹1,499.50");
    expect(
      parsePlatformTenantList({
        tenants: [{ ...payload.tenants[0]!, monthlyAmountMinor: "149900" }],
      })[0]?.monthlyAmountMinor,
    ).toBe(149900);
    expect(
      tenantDirectoryRow({
        ...records[0]!,
        industry: "Healthcare services",
      }),
    ).toMatchObject({ industry: "Healthcare services" });
  });

  it("filters live company rows by search, lifecycle, and plan", () => {
    const rows = parsePlatformTenantList(payload).map(tenantDirectoryRow);
    const schema = filterSchemas.companies!;
    expect(filterRows(rows, schema, "1524", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "0000271", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "SUB-000002", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "qa.clinic.1524@example.test", {}, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "", { status: "Trial" }, [])).toEqual([
      expect.objectContaining({ company: "North Clinic", plan: "Business" }),
    ]);
    expect(filterRows(rows, schema, "", { plan: "Starter", status: "Active" }, [])).toHaveLength(1);
    expect(filterRows(rows, schema, "missing-company", {}, [])).toHaveLength(0);
  });

  it("shows the operator tenant ID when the API has not stored a tenant code yet", () => {
    const rows = parsePlatformTenantList({
      tenants: payload.tenants.slice(0, 2).map((tenant) => {
        const rest = { ...tenant };
        delete rest.tenantCode;
        return rest;
      }),
    }).map(tenantDirectoryRow);
    expect(rows.map((row) => row.tenant)).toEqual(["0000272", "0000271"]);
    expect(filterRows(rows, filterSchemas.companies!, "0000271", {}, [])).toEqual([
      expect.objectContaining({ company: "North Clinic" }),
    ]);
  });
});
