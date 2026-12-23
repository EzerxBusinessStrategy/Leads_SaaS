import { describe, expect, it } from "vitest";
import {
  isProformaCode,
  readProformaCreate,
  readProformaFilters,
  readProformaStatusChange,
} from "./proforma-input.js";

const valid = {
  leadCode: "LD-000001",
  quotationCode: "QT-000002",
  customerName: "Rao Clinic",
  proformaDate: "2026-12-22",
};

describe("proforma input", () => {
  it("accepts a minimal proforma invoice and applies defaults", () => {
    expect(readProformaCreate(valid)).toEqual({
      leadCode: "LD-000001",
      quotationCode: "QT-000002",
      customerName: "Rao Clinic",
      customerEmail: "",
      subject: "",
      documentType: "Domestic",
      proformaDate: "2026-12-22",
      currency: "INR",
      subtotal: null,
      taxAmount: null,
      details: [],
    });
  });

  it("accepts a lead and quotation without a customer name and normalizes the currency", () => {
    expect(
      readProformaCreate({
        leadCode: "LD-000001",
        quotationCode: "QT-000004",
        proformaDate: "2026-12-22",
        currency: "usd",
        documentType: "Export",
        subtotal: "1000.50",
        taxAmount: "180",
      }),
    ).toMatchObject({
      leadCode: "LD-000001",
      quotationCode: "QT-000004",
      customerName: "",
      currency: "USD",
      documentType: "Export",
      subtotal: "1000.50",
      taxAmount: "180",
    });
  });

  it("defaults the tax amount to zero when only a subtotal is entered", () => {
    expect(readProformaCreate({ ...valid, subtotal: "50" })).toMatchObject({ subtotal: "50", taxAmount: "0" });
  });

  it("rejects values the database would refuse", () => {
    expect(readProformaCreate({ proformaDate: "2026-12-22" })).toBe(
      "Choose a lead for this proforma invoice.",
    );
    expect(readProformaCreate({ ...valid, leadCode: "lead-1" })).toBe("Choose a lead for this proforma invoice.");
    expect(readProformaCreate({ ...valid, quotationCode: "INV-000001" })).toBe(
      "Choose a quotation for this proforma invoice.",
    );
    expect(readProformaCreate({ ...valid, customerEmail: "nope" })).toBe("Enter a valid customer email address.");
    expect(readProformaCreate({ ...valid, documentType: "Local" })).toBe("Choose Domestic or Export as the document type.");
    expect(readProformaCreate({ ...valid, proformaDate: "2026-02-30" })).toBe("Choose a valid proforma invoice date.");
    expect(readProformaCreate({ customerName: "x" })).toBe("Choose a lead for this proforma invoice.");
    expect(readProformaCreate({ ...valid, currency: "RUPEE" })).toBe("Enter a valid three-letter currency code.");
    expect(readProformaCreate({ ...valid, proformaDate: undefined })).toBe("Choose a valid proforma invoice date.");
    expect(readProformaCreate({ ...valid, subtotal: "10", taxAmount: "-1" })).toBe("Enter a valid tax amount.");
    expect(readProformaCreate({ ...valid, subtotal: "0" })).toBe("The proforma invoice total must be greater than zero.");
    expect(readProformaCreate({ ...valid, taxAmount: "5" })).toBe("Enter the subtotal together with the tax amount.");
    expect(readProformaCreate({ ...valid, subtotal: "999999999999", taxAmount: "999999999999" })).toBe(
      "The proforma invoice total is too large.",
    );
    expect(readProformaCreate({ ...valid, details: "items" })).toBe("The proforma invoice details are not valid.");
  });

  it("validates detail sections", () => {
    const details = [{ section: "Items", fields: [{ label: "Item 1: Item name", value: "Scan" }] }];
    expect(readProformaCreate({ ...valid, details })).toMatchObject({ details });
    expect(readProformaCreate({ ...valid, details: [{ section: "", fields: [] }] })).toBe(
      "The proforma invoice details are not valid.",
    );
  });

  it("allows only the supported status transitions", () => {
    expect(readProformaStatusChange({ status: "Issued" })).toEqual({ status: "Issued" });
    expect(readProformaStatusChange({ status: "Cancelled" })).toEqual({ status: "Cancelled" });
    expect(readProformaStatusChange({ status: "Draft" })).toBe("Choose Issued or Cancelled.");
    expect(readProformaStatusChange({})).toBe("Choose Issued or Cancelled.");
  });

  it("reads search filters and rejects bad ones", () => {
    expect(
      readProformaFilters({
        search: "rao",
        status: "Issued",
        currency: "inr",
        from: "2026-12-01",
        to: "2026-12-31",
        leadCode: "LD-000001",
        quotationCode: "QT-000002",
        includeDetails: "true",
      }),
    ).toEqual({
      search: "rao",
      status: "Issued",
      currency: "INR",
      from: "2026-12-01",
      to: "2026-12-31",
      leadCode: "LD-000001",
      quotationCode: "QT-000002",
      includeDetails: true,
    });
    expect(readProformaFilters({})).toEqual({});
    expect(readProformaFilters({ status: "Expired" })).toBe("Choose a valid status.");
    expect(readProformaFilters({ status: ["Draft", "Issued"] })).toBe("Choose a valid status.");
    expect(readProformaFilters({ quotationCode: "x" })).toBe("Choose a valid quotation.");
    expect(readProformaFilters({ from: "2026-12-31", to: "2026-12-01" })).toBe(
      "The start date must be on or before the end date.",
    );
    expect(readProformaFilters({ includeDetails: "yes" })).toBe("Choose a valid filter.");
  });

  it("recognizes proforma codes", () => {
    expect(isProformaCode("PI-000001")).toBe(true);
    expect(isProformaCode("QT-000001")).toBe(false);
    expect(isProformaCode("PI-1; drop")).toBe(false);
  });
});