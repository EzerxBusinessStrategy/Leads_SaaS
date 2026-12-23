import { describe, expect, it } from "vitest";
import {
  readEInvoiceCancel,
  readEInvoiceCreate,
  readEInvoiceFilters,
  readPaging,
  readTaxInvoiceCreate,
  readTaxInvoiceFilters,
} from "./invoicing-input.js";

const validInvoice = {
  leadCode: "LD-000001",
  invoiceDate: "2026-12-21",
  subtotal: "1000.00",
  taxAmount: "180.00",
};

describe("tax invoice input", () => {
  it("requires a lead and normalises optional fields", () => {
    expect(readTaxInvoiceCreate({ ...validInvoice, currency: "usd", dueDate: "2027-01-05" })).toMatchObject({
      leadCode: "LD-000001",
      currency: "USD",
      dueDate: "2027-01-05",
      customerName: "",
      details: [],
    });
    expect(readTaxInvoiceCreate({ ...validInvoice, leadCode: undefined })).toBe(
      "Choose the lead this invoice belongs to.",
    );
    expect(readTaxInvoiceCreate({ ...validInvoice, leadCode: "LD-1; DROP" })).toBe(
      "Choose the lead this invoice belongs to.",
    );
  });

  it("never accepts a client supplied invoice number, tenant, or total", () => {
    const parsed = readTaxInvoiceCreate({ ...validInvoice, invoiceNumber: 5, tenantId: "x", total: "1" });
    expect(parsed).not.toBeTypeOf("string");
    expect(parsed).not.toHaveProperty("invoiceNumber");
    expect(parsed).not.toHaveProperty("tenantId");
    expect(parsed).not.toHaveProperty("total");
  });

  it("rejects bad dates, money, and zero totals", () => {
    expect(readTaxInvoiceCreate({ ...validInvoice, invoiceDate: "2026-02-30" })).toBe("Choose a valid invoice date.");
    expect(readTaxInvoiceCreate({ ...validInvoice, dueDate: "2026-12-01" })).toBe(
      "The due date must be on or after the invoice date.",
    );
    expect(readTaxInvoiceCreate({ ...validInvoice, subtotal: "12.345" })).toBe("Enter a valid invoice subtotal.");
    expect(readTaxInvoiceCreate({ ...validInvoice, subtotal: "-5" })).toBe("Enter a valid invoice subtotal.");
    expect(readTaxInvoiceCreate({ ...validInvoice, subtotal: "0", taxAmount: "0" })).toBe(
      "The invoice total must be greater than zero.",
    );
    expect(readTaxInvoiceCreate({ ...validInvoice, currency: "RUPEES" })).toBe(
      "Enter a valid three-letter currency code.",
    );
  });

  it("validates the stored section details", () => {
    const details = [{ section: "Invoice header", fields: [{ label: "Place of supply", value: "Karnataka" }] }];
    expect(readTaxInvoiceCreate({ ...validInvoice, details })).toMatchObject({ details });
    expect(readTaxInvoiceCreate({ ...validInvoice, details: "nope" })).toBe("The invoice details are not valid.");
    expect(readTaxInvoiceCreate({ ...validInvoice, details: [{ section: "", fields: [] }] })).toBe(
      "The invoice details are not valid.",
    );
    expect(
      readTaxInvoiceCreate({ ...validInvoice, details: [{ section: "A", fields: [{ label: "", value: "x" }] }] }),
    ).toBe("The invoice details are not valid.");
  });
});

describe("e-invoice input", () => {
  it("accepts a tax invoice code with optional registration details", () => {
    expect(readEInvoiceCreate({ taxInvoiceCode: "INV-000007" })).toEqual({
      taxInvoiceCode: "INV-000007",
      irn: null,
      ackNumber: null,
      ackDate: null,
      notes: "",
    });
    expect(
      readEInvoiceCreate({ taxInvoiceCode: "INV-000007", irn: "A".repeat(64), ackNumber: "112233", ackDate: "2026-12-21" }),
    ).toMatchObject({ irn: "a".repeat(64), ackNumber: "112233", ackDate: "2026-12-21" });
  });

  it("rejects malformed references and IRNs", () => {
    expect(readEInvoiceCreate({})).toBe("Choose the tax invoice to register.");
    expect(readEInvoiceCreate({ taxInvoiceCode: "LD-000001" })).toBe("Choose the tax invoice to register.");
    expect(readEInvoiceCreate({ taxInvoiceCode: "INV-000007", irn: "xyz" })).toBe(
      "The IRN must be a 64-character hexadecimal value.",
    );
    expect(readEInvoiceCreate({ taxInvoiceCode: "INV-000007", ackDate: "yesterday" })).toBe(
      "Choose a valid acknowledgement date.",
    );
  });

  it("requires a cancellation reason", () => {
    expect(readEInvoiceCancel({})).toBe("Enter the reason for cancelling this e-invoice.");
    expect(readEInvoiceCancel({ reason: "  Wrong buyer GSTIN " })).toEqual({ reason: "Wrong buyer GSTIN" });
  });
});

describe("invoice filters and paging", () => {
  it("accepts search by invoice or lead id and known enumerations only", () => {
    expect(readEInvoiceFilters({ search: "INV-000007", status: "Registered", paymentStatus: "Overdue" })).toEqual({
      search: "INV-000007",
      status: "Registered",
      paymentStatus: "Overdue",
    });
    expect(readEInvoiceFilters({ leadCode: "LD-000003" })).toEqual({ leadCode: "LD-000003" });
    expect(readEInvoiceFilters({ status: "Archived" })).toBe("Choose a valid status.");
    expect(readEInvoiceFilters({ paymentStatus: "Settled" })).toBe("Choose a valid payment status.");
    expect(readEInvoiceFilters({ search: ["a", "b"] })).toBe("Enter valid search text.");
    expect(readEInvoiceFilters({ search: "x".repeat(101) })).toBe("Enter valid search text.");
    expect(readEInvoiceFilters({ from: "2026-12-31", to: "2026-12-01" })).toBe(
      "The start date must be on or before the end date.",
    );
  });

  it("parses tax invoice filters", () => {
    expect(readTaxInvoiceFilters({ eInvoice: "without", eligible: "true", includeDetails: "false" })).toEqual({
      eInvoice: "without",
      eligible: true,
      includeDetails: false,
    });
    expect(readTaxInvoiceFilters({ eInvoice: "maybe" })).toBe("Choose a valid e-invoice filter.");
    expect(readTaxInvoiceFilters({ eligible: "yes" })).toBe("Choose a valid filter.");
  });

  it("bounds paging", () => {
    expect(readPaging({}, 25, 100)).toEqual({ limit: 25, offset: 0 });
    expect(readPaging({ limit: "50", offset: "100" }, 25, 100)).toEqual({ limit: 50, offset: 100 });
    expect(readPaging({ limit: "101" }, 25, 100)).toBe("Choose a valid page.");
    expect(readPaging({ limit: "0" }, 25, 100)).toBe("Choose a valid page.");
    expect(readPaging({ offset: "-1" }, 25, 100)).toBe("Choose a valid page.");
  });
});
