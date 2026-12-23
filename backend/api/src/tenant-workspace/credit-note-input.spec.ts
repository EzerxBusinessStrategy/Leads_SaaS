import { describe, expect, it } from "vitest";
import {
  isCreditNoteCode,
  readCreditNoteCreate,
  readCreditNoteFilters,
  readCreditNotePaging,
  readEligibleInvoicePaging,
} from "./credit-note-input.js";

const valid = {
  taxInvoiceCode: "INV-000001",
  creditNoteDate: "2026-12-23",
  amount: "150.50",
  reason: "Returned goods",
};

describe("credit note input", () => {
  it("accepts a credit note against an issued tax invoice", () => {
    expect(readCreditNoteCreate(valid)).toEqual(valid);
  });

  it("rejects values the database would refuse", () => {
    expect(readCreditNoteCreate({ ...valid, taxInvoiceCode: "CN-000001" })).toBe(
      "Choose an issued tax invoice for this credit note.",
    );
    expect(readCreditNoteCreate({ ...valid, creditNoteDate: "2026-02-30" })).toBe("Choose a valid credit note date.");
    expect(readCreditNoteCreate({ ...valid, amount: "0" })).toBe("Enter a credit amount greater than zero.");
    expect(readCreditNoteCreate({ ...valid, amount: "0.00" })).toBe("Enter a credit amount greater than zero.");
    expect(readCreditNoteCreate({ ...valid, amount: "10.123" })).toBe("Enter a credit amount greater than zero.");
    expect(readCreditNoteCreate({ ...valid, reason: "   " })).toBe("Enter the reason for this credit note.");
    expect(readCreditNoteCreate({ creditNoteDate: "2026-12-23", amount: "10", reason: "x" })).toBe(
      "Choose an issued tax invoice for this credit note.",
    );
  });

  it("ignores client-supplied tenant, number and snapshot fields", () => {
    expect(
      readCreditNoteCreate({
        ...valid,
        tenantId: "other",
        code: "CN-000099",
        customerName: "Other",
        currency: "USD",
        invoiceTotal: "1.00",
      }),
    ).toEqual(valid);
  });

  it("reads list filters and paging", () => {
    expect(readCreditNoteFilters({ search: "nair", taxInvoiceCode: "INV-000001", status: "Issued" })).toEqual({
      search: "nair",
      taxInvoiceCode: "INV-000001",
      status: "Issued",
    });
    expect(readCreditNoteFilters({ status: "Draft" })).toBe("Choose a valid status.");
    expect(readCreditNoteFilters({ from: "2026-12-24", to: "2026-12-23" })).toBe(
      "The start date must be on or before the end date.",
    );
    expect(readCreditNotePaging({ limit: "200" })).toEqual({ limit: 200, offset: 0 });
    expect(readEligibleInvoicePaging({})).toEqual({ limit: 50, offset: 0 });
    expect(isCreditNoteCode("CN-000001")).toBe(true);
    expect(isCreditNoteCode("INV-000001")).toBe(false);
  });
});
