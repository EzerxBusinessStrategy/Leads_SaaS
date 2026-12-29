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

  it("keeps lead details on accounts and contacts projected from leads", () => {
    const lead = {
      code: "LD-000001",
      firstName: "Meera",
      lastName: "Nair",
      email: "meera@clinic.test",
      phone: "+91 90000 00000",
      organization: "Nair Dental Care",
      purpose: "Chair enquiry",
      requestFor: "Dental chair",
      address: "12 MG Road",
      countryIso: "IN",
      origin: "Manual entry",
      whatsappStatus: "Not sent",
      status: "Pending",
      ownerRef: "admin@clinic.test",
      ownerName: "Clinic Admin",
      amount: "250000.00",
      followUp: null,
      createdAt: "2026-12-25T00:00:00.000Z",
      updatedAt: "2026-12-25T00:00:00.000Z",
    };
    expect(
      parseCustomerDirectory({
        accounts: [
          {
            code: "LD-000001",
            name: "Nair Dental Care",
            industry: "Chair enquiry",
            email: lead.email,
            phone: lead.phone,
            address: lead.address,
            countryIso: "IN",
            status: "Pending",
            notes: "Chair enquiry",
            ownerRef: lead.ownerRef,
            ownerName: lead.ownerName,
            createdAt: lead.createdAt,
            updatedAt: lead.updatedAt,
            source: "lead",
            lead,
          },
        ],
        contacts: [
          {
            code: "LC-000001",
            accountCode: "LD-000001",
            accountName: "Nair Dental Care",
            firstName: "Meera",
            lastName: "Nair",
            email: lead.email,
            phone: lead.phone,
            title: "Chair enquiry",
            status: "Active",
            ownerRef: lead.ownerRef,
            ownerName: lead.ownerName,
            createdAt: lead.createdAt,
            updatedAt: lead.updatedAt,
            source: "lead",
            lead,
          },
        ],
        catalog: [],
      }),
    ).toMatchObject({
      accounts: [{ code: "LD-000001", lead: { email: "meera@clinic.test", purpose: "Chair enquiry" } }],
      contacts: [{ code: "LC-000001", lead: { phone: "+91 90000 00000" } }],
    });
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
