import { describe, expect, it } from "vitest";
import {
  isQuotationCode,
  readProformaDecision,
  readQuotationCreate,
  readQuotationFilters,
  readQuotationStatusChange,
} from "./quotation-input.js";

const valid = {
  leadCode: "LD-000001",
  customerName: "Rao Clinic",
  quotationDate: "2026-12-22",
  expiryDate: "2027-01-05",
};

describe("quotation input", () => {
  it("accepts a minimal quotation and applies defaults", () => {
    expect(readQuotationCreate(valid)).toEqual({
      leadCode: "LD-000001",
      customerName: "Rao Clinic",
      customerEmail: "",
      subject: "",
      documentType: "Domestic",
      quotationDate: "2026-12-22",
      expiryDate: "2027-01-05",
      currency: "INR",
      subtotal: null,
      taxAmount: null,
      details: [],
    });
  });

  it("accepts a lead without a customer name and normalizes the currency", () => {
    const input = readQuotationCreate({
      ...valid,
      customerName: "",
      leadCode: "LD-000004",
      currency: "usd",
      documentType: "Export",
      subtotal: "1000.50",
      taxAmount: "180",
    });
    expect(input).toMatchObject({
      leadCode: "LD-000004",
      currency: "USD",
      documentType: "Export",
      subtotal: "1000.50",
      taxAmount: "180",
    });
  });

  it("defaults the tax amount to zero when only a subtotal is entered", () => {
    expect(readQuotationCreate({ ...valid, subtotal: "50" })).toMatchObject({ subtotal: "50", taxAmount: "0" });
  });

  it("rejects values the database would refuse", () => {
    expect(readQuotationCreate({ ...valid, leadCode: undefined })).toBe(
      "Choose a lead for this quotation. Create the lead first.",
    );
    expect(readQuotationCreate({ ...valid, leadCode: "lead-1" })).toBe(
      "Choose a lead for this quotation. Create the lead first.",
    );
    expect(readQuotationCreate({ ...valid, customerEmail: "not-an-email" })).toBe("Enter a valid customer email address.");
    expect(readQuotationCreate({ ...valid, documentType: "Local" })).toBe("Choose Domestic or Export as the document type.");
    expect(readQuotationCreate({ ...valid, quotationDate: "2026-02-30" })).toBe("Choose a valid quotation date.");
    expect(readQuotationCreate({ ...valid, expiryDate: "2026-12-01" })).toBe(
      "The expiry date must be on or after the quotation date.",
    );
    expect(readQuotationCreate({ ...valid, currency: "RUPEE" })).toBe("Enter a valid three-letter currency code.");
    expect(readQuotationCreate({ ...valid, subtotal: "12.345" })).toBe("Enter a valid quotation subtotal.");
    expect(readQuotationCreate({ ...valid, subtotal: "10", taxAmount: "-1" })).toBe("Enter a valid tax amount.");
    expect(readQuotationCreate({ ...valid, subtotal: "0" })).toBe("The quotation total must be greater than zero.");
    expect(readQuotationCreate({ ...valid, taxAmount: "5" })).toBe("Enter the subtotal together with the tax amount.");
    expect(readQuotationCreate({ ...valid, subtotal: "999999999999", taxAmount: "999999999999" })).toBe(
      "The quotation total is too large.",
    );
    expect(readQuotationCreate({ ...valid, details: "items" })).toBe("The quotation details are not valid.");
  });

  it("validates detail sections", () => {
    const details = [{ section: "Items", fields: [{ label: "Item 1: Item name", value: "Scan" }] }];
    expect(readQuotationCreate({ ...valid, details })).toMatchObject({ details });
    expect(readQuotationCreate({ ...valid, details: [{ section: "", fields: [] }] })).toBe(
      "The quotation details are not valid.",
    );
  });

  it("allows only the supported status transitions", () => {
    expect(readQuotationStatusChange({ status: "Sent" })).toEqual({ status: "Sent" });
    expect(readQuotationStatusChange({ status: "Accepted" })).toEqual({ status: "Accepted" });
    expect(readQuotationStatusChange({ status: "Draft" })).toBe("Choose Sent, Accepted, or Rejected.");
    expect(readQuotationStatusChange({ status: "Expired" })).toBe("Choose Sent, Accepted, or Rejected.");
    expect(readQuotationStatusChange({})).toBe("Choose Sent, Accepted, or Rejected.");
  });

  it("reads search filters and rejects bad ones", () => {
    expect(
      readQuotationFilters({
        search: "rao",
        status: "Expired",
        currency: "inr",
        from: "2026-12-01",
        to: "2026-12-31",
        leadCode: "LD-000001",
        includeDetails: "true",
      }),
    ).toEqual({
      search: "rao",
      status: "Expired",
      currency: "INR",
      from: "2026-12-01",
      to: "2026-12-31",
      leadCode: "LD-000001",
      includeDetails: true,
    });
    expect(readQuotationFilters({})).toEqual({});
    expect(readQuotationFilters({ status: "Cancelled" })).toBe("Choose a valid status.");
    expect(readQuotationFilters({ status: ["Draft", "Sent"] })).toBe("Choose a valid status.");
    expect(readQuotationFilters({ currency: "rupee" })).toBe("Choose a valid currency.");
    expect(readQuotationFilters({ from: "2026-12-31", to: "2026-12-01" })).toBe(
      "The start date must be on or before the end date.",
    );
    expect(readQuotationFilters({ leadCode: "1" })).toBe("Choose a valid lead.");
    expect(readQuotationFilters({ includeDetails: "yes" })).toBe("Choose a valid filter.");
    expect(readQuotationFilters({ bucket: "drafts" })).toEqual({ bucket: "drafts" });
    expect(readQuotationFilters({ bucket: "issued" })).toEqual({ bucket: "issued" });
    expect(readQuotationFilters({ bucket: "all" })).toBe("Choose a valid quotation list.");
  });

  it("recognizes quotation codes", () => {
    expect(isQuotationCode("QT-000001")).toBe(true);
    expect(isQuotationCode("INV-000001")).toBe(false);
    expect(isQuotationCode("QT-1; drop")).toBe(false);
  });

  it("accepts only a Yes or No proforma decision", () => {
    expect(readProformaDecision({ decision: "Yes" })).toEqual({ decision: "yes" });
    expect(readProformaDecision({ decision: " no " })).toEqual({ decision: "no" });
    expect(readProformaDecision({ decision: "maybe" })).toBe("Choose Yes or No.");
    expect(readProformaDecision({})).toBe("Choose Yes or No.");
  });
});
