import { describe, expect, it } from "vitest";
import { accountToRecord, contactToRecord, isLeadBackedCustomer } from "./customer-records";
import type { ApiLead } from "../leads/lead-records";

const lead: ApiLead = {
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
  journeyArchivedAt: null,
  deleted: false,
  createdAt: "2026-12-25T00:00:00.000Z",
  updatedAt: "2026-12-25T00:00:00.000Z",
};

describe("customer records from leads", () => {
  it("maps a lead account with every lead field", () => {
    const record = accountToRecord(
      {
        code: "LD-000001",
        name: "Nair Dental Care",
        industry: "Chair enquiry",
        email: lead.email,
        phone: lead.phone,
        address: lead.address,
        countryIso: "IN",
        status: "Pending",
        notes: "",
        ownerName: "Clinic Admin",
        updatedAt: lead.updatedAt,
        source: "lead",
        lead,
      },
      Date.parse("2026-12-25T00:01:00.000Z"),
    );
    expect(record.kind).toBe("Account");
    expect(record.id).toBe("LD-000001");
    expect(record.leadDetails?.email).toBe("meera@clinic.test");
    expect(record.invoiceDetails?.[0]?.fields.some((field) => field.label === "Request for" && field.value === "Dental chair")).toBe(
      true,
    );
    expect(isLeadBackedCustomer(record)).toBe(true);
  });

  it("maps the lead contact separately from the account", () => {
    const record = contactToRecord({
      code: "LC-000001",
      accountCode: "LD-000001",
      accountName: "Nair Dental Care",
      firstName: "Meera",
      lastName: "Nair",
      email: lead.email,
      phone: lead.phone,
      title: "Chair enquiry",
      status: "Active",
      ownerName: "Clinic Admin",
      updatedAt: lead.updatedAt,
      source: "lead",
      lead,
    });
    expect(record.id).toBe("LC-000001");
    expect(record.name).toBe("Meera Nair");
    expect(record.leadDetails?.phone).toBe("+91 90000 00000");
    expect(isLeadBackedCustomer(record)).toBe(true);
    expect(isLeadBackedCustomer({ kind: "Account", id: "ACC-000001" })).toBe(false);
  });
});
