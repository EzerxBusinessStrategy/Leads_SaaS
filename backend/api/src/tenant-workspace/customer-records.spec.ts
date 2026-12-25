import { describe, expect, it } from "vitest";
import { parseCustomerDirectory, parseTenantAccount, parseWorkspaceSettings } from "./customer-records.js";

describe("customer and workspace settings records", () => {
  it("parses a directory and rejects an incomplete payload", () => {
    const account = parseTenantAccount({
      code: "ACC-000001",
      name: "Nair Dental Care",
      industry: "Healthcare",
      email: "hello@nair.test",
      phone: "",
      address: "",
      countryIso: "IN",
      status: "Active",
      notes: "",
      ownerRef: "admin@clinic.test",
      ownerName: "Clinic Admin",
      createdAt: "2026-12-25T00:00:00.000Z",
      updatedAt: "2026-12-25T00:00:00.000Z",
    });
    expect(account?.code).toBe("ACC-000001");
    expect(
      parseCustomerDirectory({
        accounts: [account],
        contacts: [],
        catalog: [
          {
            code: "CAT-000001",
            name: "Scanner",
            kind: "Product",
            sku: "",
            unitPrice: "1499.00",
            currency: "INR",
            status: "Active",
            description: "",
            ownerRef: "admin@clinic.test",
            ownerName: "Clinic Admin",
            createdAt: "2026-12-25T00:00:00.000Z",
            updatedAt: "2026-12-25T00:00:00.000Z",
          },
        ],
      }),
    ).toMatchObject({ accounts: [{ code: "ACC-000001" }], catalog: [{ kind: "Product" }] });
    expect(parseCustomerDirectory({ accounts: [] })).toBeNull();
  });

  it("parses saved organization settings", () => {
    expect(
      parseWorkspaceSettings({
        organizationName: "QA Clinic",
        displayName: "QA Clinic",
        organizationEmail: "ops@clinic.test",
        organizationRegion: "India",
        currency: "INR",
        subdomain: "qa-clinic",
      }),
    ).toMatchObject({ organizationName: "QA Clinic", currency: "INR" });
  });
});
