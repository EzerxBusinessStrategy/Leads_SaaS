import { describe, expect, it } from "vitest";
import {
  activeFilterChips,
  dateRangeError,
  eInvoiceQuery,
  emptyEInvoiceFilters,
  hasActiveFilters,
  paymentNote,
} from "./e-invoice-filters";

describe("e-invoice filters", () => {
  it("sends only the filters that are set, plus paging and time zone", () => {
    expect(eInvoiceQuery(emptyEInvoiceFilters, 0, "Asia/Kolkata")).toBe(
      "timezone=Asia%2FKolkata&limit=15&offset=0",
    );
    const query = new URLSearchParams(
      eInvoiceQuery(
        { ...emptyEInvoiceFilters, search: "  INV-000007   LD-3 ", payment: "Overdue", status: "Registered" },
        2,
        "Asia/Kolkata",
      ),
    );
    expect(query.get("search")).toBe("INV-000007 LD-3");
    expect(query.get("paymentStatus")).toBe("Overdue");
    expect(query.get("status")).toBe("Registered");
    expect(query.get("offset")).toBe("30");
  });

  it("does not send an inverted date range", () => {
    const filters = { ...emptyEInvoiceFilters, from: "2026-12-31", to: "2026-12-01" };
    expect(dateRangeError(filters.from, filters.to)).not.toBeNull();
    const query = new URLSearchParams(eInvoiceQuery(filters, 0, ""));
    expect(query.has("from")).toBe(false);
    expect(query.has("to")).toBe(false);
  });

  it("describes active filters and detects when none are set", () => {
    expect(hasActiveFilters(emptyEInvoiceFilters)).toBe(false);
    const filters = { ...emptyEInvoiceFilters, owner: "a@b.co", payment: "Paid" as const, from: "2026-12-01" };
    expect(hasActiveFilters(filters)).toBe(true);
    expect(activeFilterChips(filters, () => "Asha").map((chip) => chip.label)).toEqual([
      "Payment: Paid",
      "Owner: Asha",
      "From 2026-12-01",
    ]);
  });

  it("explains derived payment state", () => {
    expect(paymentNote({ status: "Paid", paid: "10", outstanding: "0", overdue: false })).toBe("Payment received in full");
    expect(paymentNote({ status: "Unpaid", paid: "0", outstanding: "10", overdue: true })).toBe(
      "Overdue. No payment received",
    );
  });
});
