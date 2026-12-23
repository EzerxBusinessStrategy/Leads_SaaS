import { describe, expect, it } from "vitest";
import type { ApiTaxInvoice } from "../e-invoices/e-invoice-api";
import { deriveInvoiceAmounts, parseMinorUnits, taxInvoiceToRecord } from "./tax-invoice-records";

const summary = (fields: Array<[string, string]>) => [
  { section: "Amount summary", fields: fields.map(([label, value]) => ({ label, value })) },
];

describe("invoice amounts", () => {
  it("parses money exactly and rejects ambiguous input", () => {
    expect(parseMinorUnits("1,234.5")).toBe(123450n);
    expect(parseMinorUnits("0.07")).toBe(7n);
    expect(parseMinorUnits("12.345")).toBeNull();
    expect(parseMinorUnits("-5")).toBeNull();
    expect(parseMinorUnits("₹500")).toBeNull();
  });

  it("derives tax from the grand total without rounding errors", () => {
    expect(deriveInvoiceAmounts(summary([["Subtotal", "1000.10"], ["Grand total", "1180.12"]]))).toEqual({
      subtotal: "1000.10",
      taxAmount: "180.02",
    });
  });

  it("falls back to the sum of CGST, SGST and IGST", () => {
    expect(deriveInvoiceAmounts(summary([["Subtotal", "1000"], ["CGST", "90"], ["SGST", "90"]]))).toEqual({
      subtotal: "1000.00",
      taxAmount: "180.00",
    });
  });

  it("explains what to fix", () => {
    expect(deriveInvoiceAmounts([])).toMatchObject({ error: expect.stringContaining("subtotal") });
    expect(deriveInvoiceAmounts(summary([["Subtotal", "1000"], ["Grand total", "900"]]))).toMatchObject({
      error: expect.stringContaining("cannot be lower"),
    });
    expect(deriveInvoiceAmounts(summary([["Subtotal", "0"]]))).toEqual({
      error: "The invoice total must be greater than zero.",
    });
  });
});

describe("tax invoice record mapping", () => {
  const invoice: ApiTaxInvoice = {
    code: "INV-000012",
    leadCode: "LD-000004",
    leadName: "Asha Rao",
    leadOrganization: "Rao Clinic",
    leadEmail: "asha@rao.test",
    customerName: "Rao Clinic",
    invoiceDate: "2026-12-21",
    dueDate: null,
    currency: "INR",
    subtotal: "1000.00",
    taxAmount: "180.00",
    total: "1180.00",
    status: "Issued",
    notes: "",
    details: [{ section: "Customer details", fields: [{ label: "Customer email", value: "asha@rao.test" }] }],
    ownerRef: "owner@clinic.test",
    ownerName: "Owner",
    createdAt: "2026-12-21T09:00:00+00:00",
    updatedAt: "2026-12-21T09:00:00+00:00",
    payment: { status: "Partially paid", paid: "500.00", outstanding: "680.00", overdue: false },
    eInvoice: { code: "EI-000003", status: "Registered" },
  };

  it("keeps the server number, lead link and issued status that other modules rely on", () => {
    const record = taxInvoiceToRecord(invoice, Date.parse("2026-12-21T10:00:00Z"));
    expect(record).toMatchObject({ id: "INV-000012", kind: "Tax invoice", status: "Issued", leadId: "LD-000004", amount: 1180 });
    const header = record.invoiceDetails?.find((item) => item.section === "Invoice header");
    expect(header?.fields[0]).toEqual({ label: "Invoice number", value: "INV-000012" });
    expect(record.invoiceDetails?.find((item) => item.section === "Amount summary")?.fields).toContainEqual({
      label: "Grand total",
      value: "1180.00",
    });
    expect(record.detail).toBe("LD-000004 · Partially paid · EI-000003");
    expect(record.invoiceDetails?.some((item) => item.section === "Customer details")).toBe(true);
  });
});
