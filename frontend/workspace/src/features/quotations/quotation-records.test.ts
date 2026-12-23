import { describe, expect, it } from "vitest";
import type { DemoRecord } from "../workspace/mock-data";
import type { ApiQuotation } from "./quotation-api";
import {
  buildQuotationRequest,
  quotationDisplayStatus,
  quotationNextStatuses,
  quotationToRecord,
} from "./quotation-records";

const stored: ApiQuotation = {
  code: "QT-000003",
  leadCode: "LD-000001",
  leadName: "Asha Rao",
  customerName: "Rao Clinic",
  customerEmail: "asha@rao.test",
  subject: "MRI service",
  documentType: "Domestic",
  quotationDate: "2026-12-22",
  expiryDate: "2027-01-05",
  currency: "INR",
  subtotal: "1000.00",
  taxAmount: "180.00",
  total: "1180.00",
  status: "Draft",
  expired: false,
  details: [{ section: "Items", fields: [{ label: "Item 1: Item name", value: "Scan" }] }],
  ownerRef: "owner@clinic.test",
  ownerName: "Owner",
  createdAt: "2026-12-22T09:00:00.000Z",
  updatedAt: "2026-12-22T09:00:00.000Z",
};

function formRecord(amounts: Array<[string, string]>, overrides: Partial<DemoRecord> = {}): DemoRecord {
  return {
    id: "",
    name: "Rao Clinic",
    detail: "Quotation draft",
    kind: "Quotation",
    status: "Draft",
    owner: "Workspace user",
    amount: 0,
    updated: "Just now",
    quotation: { date: "2026-12-22", expiry: "2027-01-05", currency: "INR", documentType: "Domestic", total: "", email: "" },
    invoiceDetails: [
      { section: "Customer details", fields: [{ label: "Subject", value: "MRI service" }] },
      { section: "Amount summary", fields: amounts.map(([label, value]) => ({ label, value })) },
    ],
    ...overrides,
  };
}

describe("quotation records", () => {
  it("maps a stored quotation into the shared record shape, keeping saved sections", () => {
    const record = quotationToRecord(stored, Date.parse("2026-12-22T09:30:00.000Z"));
    expect(record).toMatchObject({
      id: "QT-000003",
      name: "Rao Clinic",
      detail: "MRI service",
      kind: "Quotation",
      status: "Draft",
      owner: "Owner",
      ownerId: "owner@clinic.test",
      amount: 1180,
      leadId: "LD-000001",
      quotation: { date: "2026-12-22", expiry: "2027-01-05", currency: "INR", documentType: "Domestic", total: "1180.00", email: "asha@rao.test" },
    });
    const sections = record.invoiceDetails ?? [];
    expect(sections.find((item) => item.section === "Items")?.fields).toHaveLength(1);
    expect(sections.find((item) => item.section === "Quotation details")?.fields[0]).toEqual({
      label: "Quotation number",
      value: "QT-000003",
    });
    expect(sections.find((item) => item.section === "Amount summary")?.fields).toEqual([
      { label: "Subtotal", value: "1000.00" },
      { label: "Grand total", value: "1180.00" },
    ]);
  });

  it("maps a standalone quotation without amounts", () => {
    const record = quotationToRecord({ ...stored, leadCode: null, subtotal: null, taxAmount: null, total: null });
    expect(record.amount).toBe(0);
    expect(record.leadId).toBeUndefined();
    expect(record.quotation?.total).toBe("");
    expect(record.invoiceDetails?.some((item) => item.section === "Amount summary")).toBe(false);
  });

  it("shows Expired for lapsed drafts and offers only valid next statuses", () => {
    expect(quotationDisplayStatus({ status: "Sent", expired: true })).toBe("Expired");
    expect(quotationDisplayStatus({ status: "Accepted", expired: false })).toBe("Accepted");
    expect(quotationDisplayStatus({ status: "Rejected", expired: false })).toBe("Denied");
    expect(quotationNextStatuses("Draft")).toEqual(["Sent"]);
    expect(quotationNextStatuses("Sent")).toEqual(["Accepted", "Rejected"]);
    for (const status of ["Accepted", "Rejected", "Denied", "Expired"]) expect(quotationNextStatuses(status)).toEqual([]);
  });

  it("builds a request without amounts when none are entered", () => {
    const built = buildQuotationRequest(formRecord([], { leadId: "LD-000001" }));
    expect(built).toMatchObject({
      request: { leadCode: "LD-000001", customerName: "Rao Clinic", subject: "MRI service", quotationDate: "2026-12-22", expiryDate: "2027-01-05", documentType: "Domestic", currency: "INR" },
    });
    expect("request" in built && "subtotal" in built.request).toBe(false);
  });

  it("derives exact amounts, includes the lead, and drops empty sections", () => {
    const built = buildQuotationRequest(
      formRecord([["Subtotal", "1000.10"], ["Grand total", "1180.12"]], { leadId: "LD-000001" }),
    );
    expect(built).toMatchObject({ request: { leadCode: "LD-000001", subtotal: "1000.10", taxAmount: "180.02" } });
    const empty = buildQuotationRequest(formRecord([], { leadId: "LD-000001", invoiceDetails: [{ section: "Terms and conditions", fields: [] }] }));
    expect("request" in empty && empty.request.details).toEqual([]);
  });

  it("explains what to fix instead of sending bad amounts or dates", () => {
    expect(buildQuotationRequest(formRecord([["CGST", "90"]], { leadId: "LD-000001" }))).toEqual({
      error: "Enter the subtotal in Amount summary as a number with up to two decimals.",
    });
    expect(buildQuotationRequest(formRecord([["Subtotal", "0"]], { leadId: "LD-000001" }))).toEqual({
      error: "The quotation total must be greater than zero.",
    });
    expect(buildQuotationRequest(formRecord([]))).toEqual({
      error: "Choose a lead for this quotation. Create the lead first.",
    });
    expect(buildQuotationRequest(formRecord([], { leadId: "lead-1" }))).toEqual({
      error: "Choose a lead for this quotation. Create the lead first.",
    });
    const withoutDates: DemoRecord = { ...formRecord([], { leadId: "LD-000001" }) };
    delete withoutDates.quotation;
    expect(buildQuotationRequest(withoutDates)).toEqual({ error: "Enter the quotation and expiry dates." });
    expect(
      buildQuotationRequest(formRecord([], { leadId: "LD-000001", quotation: { date: "2026-12-22", expiry: "2026-12-01", currency: "INR", documentType: "Domestic", total: "", email: "" } })),
    ).toEqual({ error: "The expiry date must be on or after the quotation date." });
  });
});
