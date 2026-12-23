import { describe, expect, it } from "vitest";
import type { DemoRecord } from "../workspace/mock-data";
import type { ApiProforma } from "./proforma-api";
import { buildProformaRequest, proformaNextStatuses, proformaToRecord } from "./proforma-records";

const stored: ApiProforma = {
  code: "PI-000003",
  leadCode: "LD-000001",
  leadName: "Asha Rao",
  quotationCode: "QT-000002",
  customerName: "Rao Clinic",
  customerEmail: "asha@rao.test",
  subject: "MRI service",
  documentType: "Domestic",
  proformaDate: "2026-12-22",
  currency: "INR",
  subtotal: "1000.00",
  taxAmount: "180.00",
  total: "1180.00",
  status: "Draft",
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
    detail: "Proforma invoice draft",
    kind: "Proforma invoice",
    status: "Draft",
    owner: "Workspace user",
    amount: 0,
    updated: "Just now",
    quotation: { date: "2026-12-22", expiry: "", currency: "INR", documentType: "Domestic", total: "", email: "" },
    invoiceDetails: [
      { section: "Customer details", fields: [{ label: "Subject", value: "MRI service" }] },
      { section: "Amount summary", fields: amounts.map(([label, value]) => ({ label, value })) },
    ],
    ...overrides,
  };
}

describe("proforma invoice records", () => {
  it("maps a stored proforma invoice into the shared record shape, keeping saved sections", () => {
    const record = proformaToRecord(stored, Date.parse("2026-12-22T09:30:00.000Z"));
    expect(record).toMatchObject({
      id: "PI-000003",
      name: "Rao Clinic",
      detail: "MRI service",
      kind: "Proforma invoice",
      status: "Draft",
      owner: "Owner",
      amount: 1180,
      leadId: "LD-000001",
      quotationId: "QT-000002",
      quotation: { date: "2026-12-22", expiry: "", currency: "INR", documentType: "Domestic", total: "1180.00", email: "asha@rao.test" },
    });
    const sections = record.invoiceDetails ?? [];
    expect(sections.find((item) => item.section === "Items")?.fields).toHaveLength(1);
    expect(sections.find((item) => item.section === "Invoice header")?.fields[0]).toEqual({
      label: "Invoice number",
      value: "PI-000003",
    });
    expect(sections.find((item) => item.section === "Reference details")?.fields).toContainEqual({
      label: "Quotation reference number",
      value: "QT-000002",
    });
    expect(sections.find((item) => item.section === "Amount summary")?.fields).toEqual([
      { label: "Subtotal", value: "1000.00" },
      { label: "Grand total", value: "1180.00" },
    ]);
  });

  it("maps a standalone proforma invoice without amounts", () => {
    const record = proformaToRecord({ ...stored, leadCode: null, quotationCode: null, subtotal: null, taxAmount: null, total: null });
    expect(record.amount).toBe(0);
    expect(record.leadId).toBeUndefined();
    expect(record.quotationId).toBeUndefined();
    expect(record.invoiceDetails?.some((item) => item.section === "Amount summary")).toBe(false);
  });

  it("offers only valid next statuses", () => {
    expect(proformaNextStatuses("Draft")).toEqual(["Issued", "Cancelled"]);
    expect(proformaNextStatuses("Issued")).toEqual(["Cancelled"]);
    expect(proformaNextStatuses("Cancelled")).toEqual([]);
  });

  it("builds a request without amounts when none are entered", () => {
    const built = buildProformaRequest(formRecord([], { leadId: "LD-000001", quotationId: "QT-000002" }));
    expect(built).toMatchObject({
      request: { leadCode: "LD-000001", quotationCode: "QT-000002", customerName: "Rao Clinic", subject: "MRI service", proformaDate: "2026-12-22", documentType: "Domestic", currency: "INR" },
    });
    expect("request" in built && "subtotal" in built.request).toBe(false);
  });

  it("derives exact amounts, includes the lead and quotation, and drops empty sections", () => {
    const built = buildProformaRequest(
      formRecord([["Subtotal", "1000.10"], ["Grand total", "1180.12"]], { leadId: "LD-000001", quotationId: "QT-000002" }),
    );
    expect(built).toMatchObject({
      request: { leadCode: "LD-000001", quotationCode: "QT-000002", subtotal: "1000.10", taxAmount: "180.02" },
    });
    const empty = buildProformaRequest(formRecord([], { leadId: "LD-000001", quotationId: "QT-000002", invoiceDetails: [{ section: "Terms and conditions", fields: [] }] }));
    expect("request" in empty && empty.request.details).toEqual([]);
  });

  it("explains what to fix instead of sending bad amounts, links or dates", () => {
    expect(buildProformaRequest(formRecord([["CGST", "90"]], { leadId: "LD-000001", quotationId: "QT-000002" }))).toEqual({
      error: "Enter the subtotal in Amount summary as a number with up to two decimals.",
    });
    expect(buildProformaRequest(formRecord([]))).toEqual({
      error: "Choose a lead for this proforma invoice.",
    });
    expect(buildProformaRequest(formRecord([], { leadId: "lead-1", quotationId: "QT-000002" }))).toEqual({
      error: "Choose a lead for this proforma invoice.",
    });
    expect(buildProformaRequest(formRecord([], { leadId: "LD-000001" }))).toEqual({
      error: "Choose a quotation for this proforma invoice.",
    });
    expect(buildProformaRequest(formRecord([], { leadId: "LD-000001", quotationId: "INV-000001" }))).toEqual({
      error: "Choose a quotation for this proforma invoice.",
    });
    const withoutDate: DemoRecord = { ...formRecord([], { leadId: "LD-000001", quotationId: "QT-000002" }) };
    delete withoutDate.quotation;
    expect(buildProformaRequest(withoutDate)).toEqual({ error: "Enter the proforma invoice date." });
  });
});