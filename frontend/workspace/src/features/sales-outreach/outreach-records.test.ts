import { describe, expect, it } from "vitest";
import {
  mergeOutreachSettings,
  buildOutreachRequest,
  outreachFieldsFromLead,
  outreachToRecord,
} from "./outreach-records";
import type { DemoRecord } from "../workspace/mock-data";
import type { ApiOutreach } from "./outreach-api";

const stored: ApiOutreach = {
  code: "OUT-000007",
  leadCode: "LD-000002",
  leadName: "Asha Rao",
  date: "2026-12-22",
  subject: "Introduction",
  salutation: "Dear",
  recipientName: "Asha Rao",
  organization: "Rao Clinic",
  email: "asha@rao.test",
  mobile: "",
  contactPerson: "",
  message: "Hello",
  signature: "Team",
  sectionHeading: "Commercial details",
  priceLabel: "Price",
  priceSuffix: "",
  currency: "INR",
  amount: "1500.50",
  includesHeading: "Included",
  includesItems: "Training",
  internalNotes: "VIP",
  documents: [{ id: "d1", label: "Brochure", description: "", url: "https://example.com/b.pdf" }],
  status: "Draft",
  ownerRef: "owner@clinic.test",
  ownerName: "Owner",
  createdAt: "2026-12-22T09:00:00+00:00",
  updatedAt: "2026-12-22T09:00:00+00:00",
};

describe("outreach records", () => {
  it("maps a stored outreach into a workspace record", () => {
    const record = outreachToRecord(stored, Date.parse("2026-12-22T09:30:00Z"));
    expect(record).toMatchObject({
      id: "OUT-000007",
      kind: "Introduction",
      leadId: "LD-000002",
      name: "Asha Rao · Rao Clinic",
      status: "Draft",
      amount: 1500.5,
      introductionAttachment: "Brochure",
    });
    expect(record.salesOutreach?.amount).toBe("1500.50");
    expect(record.salesOutreach?.internalNotes).toBe("VIP");
  });

  it("maps a missing amount and lead to empty values", () => {
    const record = outreachToRecord({ ...stored, amount: null, leadCode: null });
    expect(record.salesOutreach?.amount).toBe("");
    expect(record.leadId).toBeUndefined();
    expect(record.amount).toBe(0);
  });

  it("builds a save request and rejects unusable values", () => {
    const details = outreachToRecord(stored).salesOutreach!;
    const built = buildOutreachRequest(details, "LD-000002", "Email draft opened");
    expect(built).toMatchObject({
      request: { leadCode: "LD-000002", amount: "1500.50", status: "Email draft opened", recipientName: "Asha Rao" },
    });
    expect(buildOutreachRequest(details, "")).toEqual({ error: "Choose a lead. Create the lead first." });
    expect(buildOutreachRequest({ ...details, recipientName: " " }, "LD-000002")).toEqual({
      error: "Enter the customer or contact name.",
    });
    expect(buildOutreachRequest({ ...details, amount: "12.345" }, "LD-000002")).toEqual({
      error: "Enter the amount as a number with up to two decimals.",
    });
    expect(buildOutreachRequest(details, "lead-1")).toEqual({ error: "Choose a lead. Create the lead first." });
    const open = buildOutreachRequest({ ...details, amount: "" }, "LD-000002");
    expect(open).toMatchObject({ request: { leadCode: "LD-000002", amount: null } });
    expect("request" in open && "status" in open.request).toBe(false);
  });

  it("fills outreach recipient fields from a selected lead", () => {
    const lead: DemoRecord = {
      id: "LD-000002",
      name: "Rao Clinic",
      detail: "",
      status: "Pending",
      owner: "Owner",
      amount: 0,
      updated: "",
      kind: "Lead",
      leadDetails: {
        firstName: "Asha",
        lastName: "Rao",
        email: "asha@rao.test",
        phone: "+91 98765 43210",
        purpose: "",
        requestFor: "",
        organization: "Rao Clinic",
        address: "",
        createdAt: "2026-12-22T09:00:00+00:00",
        whatsappStatus: "Not sent",
        countryIso: "IN",
        origin: "Manual entry",
        leadDirection: "Inbound",
      },
    };
    expect(outreachFieldsFromLead(lead)).toEqual({
      leadId: "LD-000002",
      recipientName: "Asha Rao",
      organization: "Rao Clinic",
      email: "asha@rao.test",
      mobile: "+91 98765 43210",
      contactPerson: "Asha Rao",
    });
  });

  it("layers saved settings over neutral defaults", () => {
    const base = mergeOutreachSettings(null);
    expect(base.defaults.sectionHeading).toBe("Commercial details");
    const merged = mergeOutreachSettings({
      headerImage: "data:image/png;base64,AAAA",
      footerImage: "",
      defaults: { signature: "Team", currency: "USD", priceLabel: "Fee" },
      documents: [],
      updatedAt: null,
    });
    expect(merged).toMatchObject({
      headerImage: "data:image/png;base64,AAAA",
      defaults: { signature: "Team", currency: "USD", priceLabel: "Fee", sectionHeading: "Commercial details" },
    });
  });
});