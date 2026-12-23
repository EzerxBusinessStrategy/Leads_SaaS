import { describe, expect, it } from "vitest";
import { filterRows, filterSchemas } from "./filtering";
import { parsePlatformTenantList, tenantDirectoryRow } from "./tenant-directory";
import { parsePlatformSubscriptionList, subscriptionDirectoryRow } from "./subscription-directory";

const companyId = "ef6bb205-5864-4cce-b33b-edbfcd88ddb3";
const earlierCompanyId = "fe597987-9620-45c3-ab96-4838d07c5635";

describe("subscription directory", () => {
  it("maps live tenant subscription records into professional linked rows", () => {
    const rows = parsePlatformSubscriptionList({
      subscriptions: [
        {
          id: "SUB-000002",
          subscriptionCode: "SUB-000002",
          companyId,
          tenantCode: "0000272",
          company: "QA Clinic 1524",
          slug: "qa-clinic-1524",
          planName: "Starter",
          billingInterval: "monthly",
          monthlyAmountMinor: 149900,
          status: "active",
          createdAt: "2026-12-14T09:55:31.750Z",
          renewalAt: "2027-01-14T09:55:31.750Z",
        },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(subscriptionDirectoryRow(rows[0]!)).toMatchObject({
      id: "SUB-000002",
      subscription: "SUB-000002",
      tenant: "0000272",
      companyId,
      company: "QA Clinic 1524",
      plan: "Starter",
      interval: "Monthly",
      status: "Active",
    });
    expect(subscriptionDirectoryRow(rows[0]!).amount).toContain("1,499");
  });

  it("assigns professional IDs and finds either the subscription ID or tenant ID", () => {
    const rows = parsePlatformSubscriptionList({
      subscriptions: [
        {
          id: companyId,
          companyId,
          tenantCode: null,
          company: "QA Clinic 1524",
          slug: "qa-clinic-1524",
          planName: "Starter",
          billingInterval: "monthly",
          monthlyAmountMinor: 149900,
          status: "active",
          createdAt: "2026-12-14T09:55:31.750Z",
          renewalAt: "2027-01-14T09:55:31.750Z",
        },
        {
          id: earlierCompanyId,
          companyId: earlierCompanyId,
          tenantCode: null,
          company: "QA Clinic 1405",
          slug: "qa-clinic-1405",
          planName: "Starter",
          billingInterval: "monthly",
          monthlyAmountMinor: 149900,
          status: "active",
          createdAt: "2026-12-14T08:37:50.906Z",
          renewalAt: "2027-01-14T08:37:50.906Z",
        },
      ],
    }).map(subscriptionDirectoryRow);
    expect(rows.map((row) => row.id)).toEqual(["SUB-000002", "SUB-000001"]);
    const schema = filterSchemas.subscriptions!;
    expect(rows.map((row) => row.tenant)).toEqual(["0000272", "0000271"]);
    expect(filterRows(rows, schema, "SUB-000001", {}, [])).toEqual([
      expect.objectContaining({ company: "QA Clinic 1405", tenant: "0000271" }),
    ]);
    expect(filterRows(rows, schema, "0000271", {}, [])).toEqual([
      expect.objectContaining({ id: "SUB-000001", company: "QA Clinic 1405" }),
    ]);
    expect(filterRows(rows, schema, earlierCompanyId, {}, [])).toEqual([
      expect.objectContaining({ id: "SUB-000001", company: "QA Clinic 1405", tenant: "0000271" }),
    ]);
  });

  it("lets company search find the linked subscription ID", () => {
    const companies = parsePlatformTenantList({
      tenants: [
        {
          id: companyId,
          tenantCode: "0000272",
          subscriptionCode: "SUB-000002",
          name: "QA Clinic 1524",
          slug: "qa-clinic-1524",
          status: "active",
          planName: "Starter",
          billingInterval: "monthly",
          ownerName: "QA Admin Retest",
          ownerEmail: "qa.clinic.1524@example.test",
          monthlyAmountMinor: 149900,
          renewalAt: "2027-01-14T09:55:31.750Z",
          createdAt: "2026-12-14T09:55:31.750Z",
          adminName: "QA Admin Retest",
          adminEmail: "qa.clinic.1524@example.test",
        },
      ],
    }).map(tenantDirectoryRow);
    expect(companies[0]).toMatchObject({
      tenant: "0000272",
      subscription: "SUB-000002",
    });
    expect(filterRows(companies, filterSchemas.companies!, "SUB-000002", {}, [])).toHaveLength(1);
    expect(filterRows(companies, filterSchemas.companies!, "0000272", {}, [])).toHaveLength(1);
  });
});
